-- Apply after scheduled-message-integrity.sql. Old workers must drain before rollout.
-- Each claim has a generation; an expired invocation cannot complete a later claim.
ALTER TABLE public.notification_outbox ADD COLUMN IF NOT EXISTS claim_token uuid NOT NULL DEFAULT gen_random_uuid();
ALTER TABLE public.notification_deliveries ADD COLUMN IF NOT EXISTS claim_token uuid NOT NULL DEFAULT gen_random_uuid();
ALTER TABLE public.notification_deliveries ADD COLUMN IF NOT EXISTS cancelled_at timestamptz;
ALTER TABLE public.notification_deliveries ADD COLUMN IF NOT EXISTS cleanup_pending boolean NOT NULL DEFAULT false;
ALTER TABLE public.telegram_webhook_updates ADD COLUMN IF NOT EXISTS claim_token uuid NOT NULL DEFAULT gen_random_uuid();
ALTER TABLE public.scheduled_message_occurrences ADD COLUMN IF NOT EXISTS delivery_claim uuid;

CREATE OR REPLACE FUNCTION moc_private.notification_entity_exists(p_workspace uuid,p_type text,p_id uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog,public AS $$
 SELECT CASE p_type
  WHEN 'request' THEN EXISTS(SELECT 1 FROM public.requests WHERE id=p_id AND workspace_id=p_workspace)
  WHEN 'booking' THEN EXISTS(SELECT 1 FROM public.bookings WHERE id=p_id AND workspace_id=p_workspace)
  WHEN 'venue_booking' THEN EXISTS(SELECT 1 FROM public.venue_bookings WHERE id=p_id AND workspace_id=p_workspace)
  WHEN 'stream' THEN EXISTS(SELECT 1 FROM public.streams WHERE id=p_id AND workspace_id=p_workspace)
  WHEN 'meeting' THEN EXISTS(SELECT 1 FROM public.zoom_meetings WHERE id=p_id AND workspace_id=p_workspace)
  WHEN 'checklist_item' THEN EXISTS(SELECT 1 FROM public.checklist_items item JOIN public.checklists checklist ON checklist.id=item.checklist_id WHERE item.id=p_id AND checklist.workspace_id=p_workspace)
  WHEN 'checklist' THEN EXISTS(SELECT 1 FROM public.checklists WHERE id=p_id AND workspace_id=p_workspace)
  ELSE true END
$$;
REVOKE ALL ON FUNCTION moc_private.notification_entity_exists(uuid,text,uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION moc_private.notification_entity_exists(uuid,text,uuid) TO moc_worker;

CREATE OR REPLACE FUNCTION moc_private.cancel_entity_notifications() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
BEGIN
 UPDATE public.notification_deliveries SET cancelled_at=coalesce(cancelled_at,now()),
  cleanup_pending=telegram_message_id IS NOT NULL,
  status=CASE WHEN status='pending' THEN 'failed' ELSE status END,
  next_attempt_at=now(),last_error='Entity deleted'
 WHERE workspace_id=OLD.workspace_id AND (
  (entity_type=TG_ARGV[0] AND entity_id=OLD.id)
  OR (entity_id IS NULL AND event_key LIKE 'assignment.'||TG_ARGV[0]||':%' AND payload->>'parentId'=OLD.id::text));
 UPDATE public.notification_outbox SET status='failed',last_error='Entity deleted',claim_token=gen_random_uuid()
 WHERE workspace_id=OLD.workspace_id AND entity_type=TG_ARGV[0] AND entity_id=OLD.id
  AND event_type NOT LIKE '%.requester_deleted' AND status IN ('pending','processing');
 RETURN OLD;
END $$;
DO $$ DECLARE item record; BEGIN
 FOR item IN SELECT * FROM (VALUES ('requests','request'),('bookings','booking'),('venue_bookings','venue_booking'),('streams','stream'),('zoom_meetings','meeting'),('checklists','checklist')) AS x(relation,entity) LOOP
  EXECUTE format('DROP TRIGGER IF EXISTS cancel_entity_notifications ON public.%I',item.relation);
  EXECUTE format('CREATE TRIGGER cancel_entity_notifications BEFORE DELETE ON public.%I FOR EACH ROW EXECUTE FUNCTION moc_private.cancel_entity_notifications(%L)',item.relation,item.entity);
 END LOOP;
END $$;
-- Retain the cancellation receipts used to clean up an in-flight late send.
DROP TRIGGER IF EXISTS zoom_meetings_cleanup_notifications ON public.zoom_meetings;
DROP FUNCTION IF EXISTS public.cleanup_zoom_meeting_notifications();

DROP FUNCTION IF EXISTS public.claim_telegram_webhook_update(bigint,jsonb);
DROP FUNCTION IF EXISTS public.complete_telegram_webhook_update(bigint);
DROP FUNCTION IF EXISTS public.fail_telegram_webhook_update(bigint,text);
CREATE OR REPLACE FUNCTION public.claim_telegram_webhook_update(p_update_id bigint,p_payload jsonb,p_claim uuid) RETURNS text
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
DECLARE current_status text;
BEGIN
 IF p_update_id IS NULL OR p_update_id<0 OR jsonb_typeof(p_payload)<>'object' OR p_claim IS NULL THEN RAISE EXCEPTION 'Invalid Telegram update payload'; END IF;
 INSERT INTO public.telegram_webhook_updates(update_id,payload,claim_token) VALUES(p_update_id,p_payload,p_claim) ON CONFLICT DO NOTHING;
 IF FOUND THEN RETURN 'claimed'; END IF;
 UPDATE public.telegram_webhook_updates SET payload=p_payload,status='processing',attempts=attempts+1,
  processing_started_at=now(),processed_at=NULL,last_error=NULL,claim_token=p_claim
 WHERE update_id=p_update_id AND (status='failed' OR (status='processing' AND processing_started_at<now()-interval '5 minutes'));
 IF FOUND THEN RETURN 'claimed'; END IF;
 SELECT status INTO current_status FROM public.telegram_webhook_updates WHERE update_id=p_update_id;
 RETURN CASE WHEN current_status='processed' THEN 'processed' ELSE 'in_progress' END;
END $$;
CREATE OR REPLACE FUNCTION public.complete_telegram_webhook_update(p_update_id bigint,p_claim uuid) RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
BEGIN
 UPDATE public.telegram_webhook_updates SET status='processed',processed_at=now(),last_error=NULL
 WHERE update_id=p_update_id AND status='processing' AND claim_token=p_claim;
 RETURN FOUND;
END $$;
CREATE OR REPLACE FUNCTION public.fail_telegram_webhook_update(p_update_id bigint,p_error text,p_claim uuid) RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
BEGIN
 UPDATE public.telegram_webhook_updates SET status='failed',last_error=left(p_error,1000)
 WHERE update_id=p_update_id AND status='processing' AND claim_token=p_claim;
 RETURN FOUND;
END $$;
REVOKE ALL ON FUNCTION public.claim_telegram_webhook_update(bigint,jsonb,uuid),public.complete_telegram_webhook_update(bigint,uuid),public.fail_telegram_webhook_update(bigint,text,uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.claim_telegram_webhook_update(bigint,jsonb,uuid),public.complete_telegram_webhook_update(bigint,uuid),public.fail_telegram_webhook_update(bigint,text,uuid) TO moc_worker;

DROP FUNCTION IF EXISTS public.begin_scheduled_delivery(uuid);
DROP FUNCTION IF EXISTS public.finish_scheduled_delivery(uuid,integer,bigint,text,boolean);
CREATE OR REPLACE FUNCTION public.begin_scheduled_delivery(p_delivery uuid,p_claim uuid) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path='public','moc_private','pg_temp' AS $$
DECLARE q public.notification_deliveries; o public.scheduled_message_occurrences; s public.scheduled_message_schedules; source_id uuid;
BEGIN
 SELECT * INTO STRICT q FROM public.notification_deliveries WHERE id=p_delivery;
 IF q.status<>'processing' OR q.claim_token IS DISTINCT FROM p_claim OR q.scheduled_occurrence_id IS NULL THEN RETURN NULL; END IF;
 SELECT * INTO STRICT o FROM public.scheduled_message_occurrences WHERE id=q.scheduled_occurrence_id FOR UPDATE;
 SELECT * INTO STRICT q FROM public.notification_deliveries WHERE id=p_delivery FOR UPDATE;
 IF q.status<>'processing' OR q.claim_token IS DISTINCT FROM p_claim THEN RETURN NULL; END IF;
 SELECT * INTO STRICT s FROM public.scheduled_message_schedules WHERE id=o.schedule_id;
 IF o.delivery_lease IS NOT NULL AND o.lease_until>clock_timestamp() THEN RETURN jsonb_build_object('busy',true); END IF;
 IF q.scheduled_operation='delete' THEN
  IF o.state<>'cancelled' OR o.telegram_message_id IS NULL THEN UPDATE public.notification_deliveries SET status='failed',last_error='No cancelled Telegram message to delete' WHERE id=q.id; RETURN NULL; END IF;
 ELSIF q.scheduled_operation='send' THEN
  IF o.state NOT IN ('scheduled','sending') OR o.legacy_closed THEN UPDATE public.notification_deliveries SET status='failed',last_error='Occurrence cannot be sent' WHERE id=q.id; RETURN NULL; END IF;
  IF NOT coalesce((q.payload->>'manual')::boolean,false) AND (NOT s.enabled OR o.send_on>clock_timestamp()) THEN
   UPDATE public.notification_deliveries SET status='pending',next_attempt_at=greatest(clock_timestamp()+interval '1 minute',o.send_on) WHERE id=q.id; RETURN NULL;
  END IF;
  IF o.post_role='follow_up' AND NOT EXISTS(SELECT 1 FROM public.scheduled_message_occurrences p WHERE p.id=o.parent_occurrence_id AND p.state='sent' AND p.telegram_message_id IS NOT NULL) THEN
   UPDATE public.notification_deliveries SET status='pending',next_attempt_at=clock_timestamp()+interval '1 minute' WHERE id=q.id; RETURN NULL;
  END IF;
 ELSIF q.scheduled_operation='resend' THEN
  IF o.state<>'sent' OR o.telegram_message_id IS NULL OR o.legacy_closed THEN UPDATE public.notification_deliveries SET status='failed',last_error='Occurrence cannot be resent' WHERE id=q.id; RETURN NULL; END IF;
 ELSIF q.scheduled_operation='expire' THEN
  UPDATE public.notification_deliveries SET status='failed',last_error='Scheduled-message expiry is no longer supported' WHERE id=q.id; RETURN NULL;
 ELSIF o.state<>'sent' OR o.telegram_message_id IS NULL OR o.legacy_closed THEN
  UPDATE public.notification_deliveries SET status='failed',last_error='Original message unavailable' WHERE id=q.id; RETURN NULL;
 END IF;
 PERFORM moc_private.scheduled_validate_destination(o.workspace_id,s.group_chat_id,s.thread_id);
 IF q.scheduled_operation='send' AND o.post_role='primary' AND o.message_type='attendance' AND NOT o.roster_frozen THEN
  INSERT INTO public.scheduled_message_responses(occurrence_id,user_id,name)
  SELECT o.id,u.id,trim(concat_ws(' ',u.name,u.surname)) FROM unnest(o.attendee_ids) WITH ORDINALITY chosen(user_id,ordinality)
   JOIN public.workspace_users w ON w.user_id=chosen.user_id AND w.workspace_id=o.workspace_id
   JOIN public.users u ON u.id=w.user_id ORDER BY chosen.ordinality ON CONFLICT DO NOTHING;
 END IF;
 UPDATE public.scheduled_message_occurrences SET delivery_lease=q.id,delivery_claim=p_claim,lease_until=clock_timestamp()+interval '2 minutes',roster_frozen=true,
  state=CASE WHEN q.scheduled_operation='send' THEN 'sending' ELSE state END WHERE id=o.id;
 source_id:=CASE WHEN o.post_role='follow_up' THEN o.parent_occurrence_id ELSE o.id END;
 RETURN jsonb_build_object('workspaceTimezone',public.workspace_timezone(o.workspace_id),'occurrence',to_jsonb(o),
  'responses',(SELECT coalesce(jsonb_agg(to_jsonb(r) ORDER BY coalesce(array_position(parent_row.attendee_ids,r.user_id),2147483647),r.name,r.user_id),'[]'::jsonb)
   FROM public.scheduled_message_responses r JOIN public.scheduled_message_occurrences parent_row ON parent_row.id=source_id WHERE r.occurrence_id=source_id));
END $$;

CREATE OR REPLACE FUNCTION public.finish_scheduled_delivery(p_delivery uuid,p_revision integer,p_message bigint,p_error text DEFAULT NULL,p_ambiguous boolean DEFAULT false,p_claim uuid DEFAULT NULL,p_terminal boolean DEFAULT false,p_retry_at timestamptz DEFAULT NULL) RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path='public','moc_private','pg_temp' AS $$
DECLARE q public.notification_deliveries; o public.scheduled_message_occurrences; child uuid;
BEGIN
 SELECT * INTO STRICT q FROM public.notification_deliveries WHERE id=p_delivery;
 SELECT * INTO STRICT o FROM public.scheduled_message_occurrences WHERE id=q.scheduled_occurrence_id FOR UPDATE;
 SELECT * INTO STRICT q FROM public.notification_deliveries WHERE id=p_delivery FOR UPDATE;
 IF q.status<>'processing' OR q.claim_token IS DISTINCT FROM p_claim OR o.delivery_lease IS DISTINCT FROM q.id OR o.delivery_claim IS DISTINCT FROM p_claim THEN RETURN false; END IF;
 UPDATE public.scheduled_message_occurrences SET delivery_lease=NULL,delivery_claim=NULL,lease_until=NULL,last_sync_error=p_error,
  state=CASE WHEN o.state='cancelled' THEN 'cancelled' WHEN q.scheduled_operation IN ('send','resend') THEN
    CASE WHEN p_error IS NULL AND p_message IS NOT NULL THEN 'sent' WHEN p_ambiguous THEN 'unknown'
     WHEN q.scheduled_operation='resend' THEN 'sent' ELSE 'scheduled' END ELSE state END,
  telegram_message_id=CASE WHEN q.scheduled_operation IN ('send','resend') AND p_error IS NULL AND p_message IS NOT NULL THEN p_message ELSE telegram_message_id END,
  synced_revision=CASE WHEN p_error IS NULL THEN greatest(synced_revision,p_revision) ELSE synced_revision END WHERE id=o.id;
 IF o.state='cancelled' AND p_error IS NULL AND p_message IS NOT NULL AND q.scheduled_operation IN ('send','resend') THEN PERFORM moc_private.queue_scheduled_message(o.id,'delete'); END IF;
 IF o.state<>'cancelled' AND p_error IS NULL AND o.revision>p_revision AND q.scheduled_operation<>'delete' THEN PERFORM moc_private.queue_scheduled_message(o.id,'edit'); END IF;
 IF o.state<>'cancelled' AND q.scheduled_operation='send' AND o.post_role='primary' AND p_error IS NULL AND p_message IS NOT NULL THEN
  SELECT id INTO child FROM public.scheduled_message_occurrences WHERE parent_occurrence_id=o.id AND post_role='follow_up';
  IF child IS NOT NULL AND EXISTS(SELECT 1 FROM public.scheduled_message_occurrences c WHERE c.id=child AND c.send_on<=clock_timestamp() AND c.state='scheduled') THEN
   PERFORM moc_private.queue_scheduled_message(child,'send');
  END IF;
 END IF;
 UPDATE public.notification_deliveries SET status=CASE WHEN p_error IS NULL THEN 'sent' WHEN p_ambiguous OR p_terminal THEN 'failed' ELSE 'pending' END,
  attempt_count=attempt_count+1,last_error=p_error,next_attempt_at=coalesce(p_retry_at,clock_timestamp()+interval '2 minutes'),
  sent_at=CASE WHEN p_error IS NULL THEN clock_timestamp() ELSE sent_at END,
  telegram_message_id=CASE WHEN p_error IS NULL THEN coalesce(p_message,o.telegram_message_id) ELSE telegram_message_id END WHERE id=q.id;
 RETURN true;
END $$;

CREATE OR REPLACE FUNCTION public.recover_scheduled_deliveries() RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
DECLARE o public.scheduled_message_occurrences; q public.notification_deliveries;
BEGIN
 FOR o IN SELECT * FROM public.scheduled_message_occurrences WHERE delivery_lease IS NOT NULL AND lease_until<clock_timestamp() FOR UPDATE LOOP
  SELECT * INTO q FROM public.notification_deliveries WHERE id=o.delivery_lease FOR UPDATE;
  IF q.scheduled_operation IN ('send','resend') THEN
   UPDATE public.scheduled_message_occurrences SET state=CASE WHEN state='cancelled' THEN state ELSE 'unknown' END,
    last_sync_error='Send interrupted; verify Telegram before reconciliation',delivery_lease=NULL,delivery_claim=NULL,lease_until=NULL WHERE id=o.id;
   UPDATE public.notification_deliveries SET status='failed',claim_token=gen_random_uuid(),last_error='Send outcome unknown; automatic resend disabled'
    WHERE id=q.id AND status IN ('pending','processing');
  ELSE
   UPDATE public.scheduled_message_occurrences SET delivery_lease=NULL,delivery_claim=NULL,lease_until=NULL WHERE id=o.id;
   UPDATE public.notification_deliveries SET status='pending',claim_token=gen_random_uuid() WHERE id=q.id AND status='processing';
  END IF;
 END LOOP;
 -- A claimed job that never began has not contacted Telegram and is safe to retry.
 UPDATE public.notification_deliveries job SET status='pending',claim_token=gen_random_uuid()
 WHERE job.scheduled_operation IS NOT NULL AND job.status='processing' AND job.last_attempt_at<clock_timestamp()-interval '5 minutes'
  AND NOT EXISTS(SELECT 1 FROM public.scheduled_message_occurrences occurrence WHERE occurrence.delivery_lease=job.id);
 UPDATE public.notification_deliveries job SET status='failed',last_error='Send outcome unknown; automatic resend disabled'
 FROM public.scheduled_message_occurrences occurrence WHERE job.scheduled_occurrence_id=occurrence.id AND job.scheduled_operation IN ('send','resend')
  AND occurrence.state='unknown' AND job.status IN ('pending','processing');
END $$;
REVOKE ALL ON FUNCTION public.begin_scheduled_delivery(uuid,uuid),public.finish_scheduled_delivery(uuid,integer,bigint,text,boolean,uuid,boolean,timestamptz) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.begin_scheduled_delivery(uuid,uuid),public.finish_scheduled_delivery(uuid,integer,bigint,text,boolean,uuid,boolean,timestamptz) TO moc_worker;
