-- Apply after notification-integrity.sql with scheduled writers and workers paused.
CREATE OR REPLACE FUNCTION public.request_scheduled_send(p_actor uuid,p_id uuid,p_revision integer) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path='public','moc_private','pg_temp' AS $$
DECLARE o public.scheduled_message_occurrences;
BEGIN
 SELECT * INTO STRICT o FROM public.scheduled_message_occurrences WHERE id=p_id FOR UPDATE;
 IF NOT moc_private.scheduled_actor_context_matches(p_actor) THEN RAISE EXCEPTION 'Actor does not match authenticated context'; END IF;
 IF NOT moc_private.scheduled_actor_can(p_actor,o.workspace_id) THEN RAISE EXCEPTION 'Not authorised'; END IF;
 IF o.post_role<>'primary' THEN RAISE EXCEPTION 'Follow-up messages are sent automatically'; END IF;
 IF o.legacy_closed OR o.state<>'scheduled' THEN RAISE EXCEPTION 'Message cannot be sent'; END IF;
 IF o.revision IS DISTINCT FROM p_revision THEN RAISE EXCEPTION 'Message changed; reopen it before sending'; END IF;
 PERFORM moc_private.queue_scheduled_message(o.id,'send');
 UPDATE public.notification_deliveries SET
  payload=CASE WHEN status='failed' OR (payload->'manualRevision') IS DISTINCT FROM to_jsonb(p_revision)
    THEN coalesce(payload,'{}'::jsonb)||jsonb_build_object(
     'manual',true,'manualRevision',p_revision,
     'telegramActor',jsonb_strip_nulls(jsonb_build_object('source','member','name',
      nullif(trim((SELECT concat_ws(' ',u.name,u.surname) FROM public.users u WHERE u.id=p_actor)),''))))
    ELSE payload END,
  next_attempt_at=clock_timestamp(),status=CASE WHEN status='failed' THEN 'pending' ELSE status END
 WHERE scheduled_occurrence_id=o.id AND scheduled_operation='send';
END $$;

-- The creation function uses this owner-only entry point in the same transaction
-- as materializing the new occurrence. Management callers must supply their revision.
CREATE OR REPLACE FUNCTION public.request_scheduled_send(p_actor uuid,p_id uuid) RETURNS void
LANGUAGE sql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
 SELECT public.request_scheduled_send(p_actor,p_id,
  (SELECT revision FROM public.scheduled_message_occurrences WHERE id=p_id))
$$;
REVOKE ALL ON FUNCTION public.request_scheduled_send(uuid,uuid),public.request_scheduled_send(uuid,uuid,integer)
 FROM PUBLIC,moc_app,moc_public,moc_worker;
GRANT EXECUTE ON FUNCTION public.request_scheduled_send(uuid,uuid,integer) TO moc_app,moc_worker;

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
  IF coalesce((q.payload->>'manual')::boolean,false) AND (q.payload->'manualRevision') IS DISTINCT FROM to_jsonb(o.revision) THEN
   -- The current revision needs its own manual confirmation. Keep the normal schedule.
   UPDATE public.notification_deliveries SET status='pending',
    payload=(payload-'manual'-'manualRevision')||jsonb_build_object('telegramActor',jsonb_build_object('source','automation')),
    next_attempt_at=greatest(clock_timestamp()+interval '1 minute',o.send_on),
    last_error='Message changed; reopen it before sending' WHERE id=q.id;
   RETURN NULL;
  END IF;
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
  state=CASE WHEN o.state='cancelled' THEN 'cancelled'
    WHEN q.scheduled_operation='resend' THEN o.state
    WHEN q.scheduled_operation='send' THEN
     CASE WHEN p_error IS NULL AND p_message IS NOT NULL THEN 'sent' WHEN p_ambiguous THEN 'unknown' ELSE 'scheduled' END
    ELSE o.state END,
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
   UPDATE public.scheduled_message_occurrences SET
    state=CASE WHEN state='cancelled' OR (q.scheduled_operation='resend' AND state='sent' AND telegram_message_id IS NOT NULL)
     THEN state ELSE 'unknown' END,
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
-- Recover previously demoted originals only when a successful delivery records
-- the same Telegram identity and a failed resend accounts for the demotion.
UPDATE public.scheduled_message_occurrences o SET state='sent'
WHERE o.state='unknown' AND NOT o.legacy_closed AND o.telegram_message_id IS NOT NULL
 AND EXISTS(SELECT 1 FROM public.notification_deliveries q WHERE q.scheduled_occurrence_id=o.id
  AND q.scheduled_operation IN ('send','resend') AND q.status='sent' AND q.telegram_message_id=o.telegram_message_id)
 AND EXISTS(SELECT 1 FROM public.notification_deliveries q WHERE q.scheduled_occurrence_id=o.id
  AND q.scheduled_operation='resend' AND q.status='failed');
