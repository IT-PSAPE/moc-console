-- Apply after notification-integrity.sql. Scheduled operations keep their own destination policy.
-- Preserve historical route identity: deletion must not turn a routed send into an override.
ALTER TABLE public.notification_deliveries DROP CONSTRAINT IF EXISTS notification_deliveries_route_id_fkey;
COMMENT ON COLUMN public.notification_deliveries.route_id IS 'Original route identity; retained after route deletion and revalidated before ordinary sends.';
CREATE OR REPLACE FUNCTION moc_private.notification_destination_is_current(p_workspace uuid,p_scope text,p_user uuid,p_chat text,p_thread bigint,p_route uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog,public AS $$
 SELECT CASE p_scope
  WHEN 'group' THEN EXISTS(SELECT 1 FROM public.telegram_groups g
   WHERE g.workspace_id=p_workspace AND g.chat_id=p_chat AND g.active AND g.removed_at IS NULL
    AND (p_thread IS NULL OR EXISTS(SELECT 1 FROM public.telegram_group_topics t WHERE t.group_chat_id=g.chat_id AND t.thread_id=p_thread AND NOT t.closed)))
  WHEN 'dm' THEN EXISTS(SELECT 1 FROM public.users u
   JOIN public.workspace_users w ON w.user_id=u.id AND w.workspace_id=p_workspace
   JOIN public.roles r ON r.id=w.role_id AND r.can_read
   WHERE (p_user IS NULL OR u.id=p_user) AND u.telegram_chat_id=p_chat)
  ELSE false END
  AND (p_route IS NULL OR EXISTS(SELECT 1 FROM public.notification_routes route
   WHERE route.id=p_route AND route.workspace_id=p_workspace AND route.enabled AND (
    (p_scope='group' AND route.group_chat_id=p_chat AND route.thread_id IS NOT DISTINCT FROM p_thread)
    OR (p_scope='dm' AND route.user_id=p_user AND route.group_chat_id IS NULL))))
$$;
REVOKE ALL ON FUNCTION moc_private.notification_destination_is_current(uuid,text,uuid,text,bigint,uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION moc_private.notification_destination_is_current(uuid,text,uuid,text,bigint,uuid) TO moc_worker;

-- A retiring route is still present in its BEFORE DELETE trigger. Other changes
-- cancel only destinations that are no longer usable in their current workspace.
CREATE OR REPLACE FUNCTION moc_private.cancel_unavailable_notification_deliveries(p_workspace uuid,p_retiring_route uuid DEFAULT NULL) RETURNS bigint
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
DECLARE affected bigint;
BEGIN
 UPDATE public.notification_deliveries d SET status='failed',cancelled_at=coalesce(cancelled_at,now()),last_error='Notification destination retired'
 WHERE d.workspace_id=p_workspace AND d.scheduled_operation IS NULL AND d.status IN ('pending','processing') AND (
  d.route_id=p_retiring_route OR (p_retiring_route IS NULL AND NOT moc_private.notification_destination_is_current(d.workspace_id,d.scope,d.recipient_user_id,d.chat_id,d.thread_id,d.route_id)));
 -- Keep the claim token: an in-flight accepted send must still record its ID
 -- before the existing late-send path queues safe Telegram cleanup.
 GET DIAGNOSTICS affected=ROW_COUNT;
 RETURN affected;
END $$;
REVOKE ALL ON FUNCTION moc_private.cancel_unavailable_notification_deliveries(uuid,uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION moc_private.cancel_unavailable_notification_deliveries(uuid,uuid) TO moc_worker;

CREATE OR REPLACE FUNCTION moc_private.retire_notification_destination() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
DECLARE workspace uuid;
BEGIN
 IF TG_TABLE_NAME='notification_routes' THEN
  PERFORM moc_private.cancel_unavailable_notification_deliveries(OLD.workspace_id,CASE WHEN TG_OP='DELETE' THEN OLD.id ELSE NULL END);
 ELSIF TG_TABLE_NAME='telegram_groups' THEN
  PERFORM moc_private.cancel_unavailable_notification_deliveries(OLD.workspace_id);
 ELSE
  SELECT workspace_id INTO workspace FROM public.telegram_groups WHERE chat_id=OLD.group_chat_id;
  IF workspace IS NOT NULL THEN PERFORM moc_private.cancel_unavailable_notification_deliveries(workspace); END IF;
 END IF;
 RETURN OLD;
END $$;
REVOKE ALL ON FUNCTION moc_private.retire_notification_destination() FROM PUBLIC;

DROP TRIGGER IF EXISTS retire_notification_group ON public.telegram_groups;
CREATE TRIGGER retire_notification_group AFTER UPDATE OF active,removed_at,workspace_id,chat_id OR DELETE ON public.telegram_groups
 FOR EACH ROW EXECUTE FUNCTION moc_private.retire_notification_destination();
DROP TRIGGER IF EXISTS retire_notification_topic ON public.telegram_group_topics;
CREATE TRIGGER retire_notification_topic AFTER UPDATE OF closed,group_chat_id,thread_id OR DELETE ON public.telegram_group_topics
 FOR EACH ROW EXECUTE FUNCTION moc_private.retire_notification_destination();
DROP TRIGGER IF EXISTS retire_notification_route ON public.notification_routes;
CREATE TRIGGER retire_notification_route AFTER UPDATE OF enabled,group_chat_id,thread_id,user_id,workspace_id ON public.notification_routes
 FOR EACH ROW EXECUTE FUNCTION moc_private.retire_notification_destination();
DROP TRIGGER IF EXISTS delete_notification_route ON public.notification_routes;
CREATE TRIGGER delete_notification_route BEFORE DELETE ON public.notification_routes
 FOR EACH ROW EXECUTE FUNCTION moc_private.retire_notification_destination();

-- Old SET NULL rows cannot be classified from mutable outbox options. Retain
-- them for explicit review; new writes capture immutable per-delivery origin.
ALTER TABLE public.notification_deliveries ADD COLUMN IF NOT EXISTS destination_origin text;
ALTER TABLE public.notification_deliveries ADD COLUMN IF NOT EXISTS destination_review_reason text;
ALTER TABLE public.notification_deliveries ADD COLUMN IF NOT EXISTS destination_review_previous_status text;
ALTER TABLE public.notification_deliveries ADD COLUMN IF NOT EXISTS destination_reviewed_at timestamptz;
ALTER TABLE public.notification_deliveries DROP CONSTRAINT IF EXISTS notification_deliveries_destination_origin_check;
ALTER TABLE public.notification_deliveries ADD CONSTRAINT notification_deliveries_destination_origin_check
 CHECK (destination_origin IN ('route','explicit','direct','legacy_unknown'));
UPDATE public.notification_deliveries SET destination_origin=CASE
 WHEN scheduled_operation IS NOT NULL OR cleanup_pending THEN 'direct'
 WHEN route_id IS NOT NULL THEN 'route' WHEN scope='dm' THEN 'direct' ELSE 'legacy_unknown' END
 WHERE destination_origin IS NULL;
UPDATE public.notification_deliveries SET destination_review_previous_status=status,
 destination_review_reason='Legacy notification destination needs review because its original route identity is unavailable.',
 status=CASE WHEN status IN ('pending','processing') THEN 'failed' ELSE status END
 WHERE destination_origin='legacy_unknown' AND scheduled_operation IS NULL AND telegram_deleted_at IS NULL
  AND destination_review_reason IS NULL AND destination_reviewed_at IS NULL;

CREATE OR REPLACE FUNCTION moc_private.preserve_notification_destination_review() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
BEGIN
 IF NEW.destination_origin='legacy_unknown' AND NEW.scheduled_operation IS NULL THEN
  IF NEW.status IN ('pending','processing') THEN NEW.status:='failed'; END IF;
  IF NEW.status='sent' AND OLD.status IS DISTINCT FROM 'sent' THEN
   NEW.cancelled_at:=coalesce(NEW.cancelled_at,now());
   NEW.cleanup_pending:=NEW.telegram_message_id IS NOT NULL;
   NEW.next_attempt_at:=now();
   IF NEW.telegram_message_id IS NULL THEN NEW.status:='failed'; END IF;
  END IF;
 END IF;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION moc_private.preserve_notification_destination_review() FROM PUBLIC;
DROP TRIGGER IF EXISTS preserve_notification_destination_review ON public.notification_deliveries;
CREATE TRIGGER preserve_notification_destination_review BEFORE UPDATE OF status,telegram_message_id ON public.notification_deliveries
 FOR EACH ROW EXECUTE FUNCTION moc_private.preserve_notification_destination_review();

CREATE OR REPLACE FUNCTION moc_private.capture_notification_destination_origin() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
DECLARE parent_origin text;
BEGIN
 IF NEW.scheduled_operation IS NOT NULL OR NEW.cleanup_pending THEN NEW.destination_origin:='direct';
 ELSIF NEW.route_id IS NOT NULL THEN NEW.destination_origin:='route';
 ELSIF NEW.destination_origin IS NULL THEN
  IF NEW.scope='dm' THEN NEW.destination_origin:='direct';
  ELSE
   SELECT d.destination_origin INTO parent_origin FROM public.notification_deliveries d
    WHERE d.id=NEW.parent_delivery_id AND d.workspace_id=NEW.workspace_id AND d.chat_id=NEW.chat_id AND d.thread_id IS NOT DISTINCT FROM NEW.thread_id;
   IF parent_origin IN ('explicit','direct') THEN NEW.destination_origin:=parent_origin;
   ELSIF EXISTS(SELECT 1 FROM public.notification_outbox o CROSS JOIN LATERAL jsonb_array_elements(
      CASE WHEN jsonb_typeof(o.payload->'destinations')='array' THEN o.payload->'destinations' ELSE '[]'::jsonb END) target
     WHERE o.event_key=NEW.event_key AND o.workspace_id=NEW.workspace_id AND target->>'groupChatId'=NEW.chat_id
      AND ((NEW.thread_id IS NULL AND target->'threadId'='null'::jsonb)
       OR (jsonb_typeof(target->'threadId')='number' AND target->>'threadId'=NEW.thread_id::text))) THEN NEW.destination_origin:='explicit';
   ELSE NEW.destination_origin:='legacy_unknown'; END IF;
  END IF;
 END IF;
 IF NEW.destination_origin='legacy_unknown' AND NEW.scheduled_operation IS NULL THEN
  NEW.destination_review_previous_status:=NEW.status;
  NEW.destination_review_reason:='Legacy notification destination needs review because its original route identity is unavailable.';
  IF NEW.status IN ('pending','processing') THEN NEW.status:='failed'; END IF;
 END IF;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION moc_private.capture_notification_destination_origin() FROM PUBLIC;
DROP TRIGGER IF EXISTS capture_notification_destination_origin ON public.notification_deliveries;
CREATE TRIGGER capture_notification_destination_origin BEFORE INSERT ON public.notification_deliveries
 FOR EACH ROW EXECUTE FUNCTION moc_private.capture_notification_destination_origin();
ALTER TABLE public.notification_deliveries ALTER COLUMN destination_origin SET NOT NULL;

CREATE OR REPLACE FUNCTION moc_private.notification_actor_can_review(p_actor uuid,p_workspace uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog,public AS $$
 SELECT coalesce(moc_private.actor_id()=p_actor,false) AND EXISTS(SELECT 1 FROM public.workspace_users w JOIN public.roles r ON r.id=w.role_id
  WHERE w.user_id=p_actor AND w.workspace_id=p_workspace AND r.can_manage_roles AND r.can_read)
$$;
REVOKE ALL ON FUNCTION moc_private.notification_actor_can_review(uuid,uuid) FROM PUBLIC;

CREATE OR REPLACE FUNCTION public.list_notification_destination_reviews(p_actor uuid,p_workspace uuid,p_created_at timestamptz DEFAULT NULL,p_id uuid DEFAULT NULL) RETURNS TABLE(
 id uuid,event_type text,entity_type text,entity_id uuid,title text,group_chat_id text,thread_id double precision,destination_label text,reason text,created_at text,attempt_count integer,can_resume boolean,blocked_reason text,already_sent boolean)
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
BEGIN
 IF NOT moc_private.notification_actor_can_review(p_actor,p_workspace) THEN RAISE EXCEPTION 'Not authorised' USING ERRCODE='42501'; END IF;
 RETURN QUERY SELECT d.id,d.event_type,d.entity_type,d.entity_id,
  coalesce(nullif(d.payload->>'title',''),nullif(d.payload->>'topic',''),'Telegram notification'),d.chat_id,
  CASE WHEN d.thread_id BETWEEN 1 AND 9007199254740991 THEN d.thread_id::double precision ELSE NULL END,
  coalesce(g.title,d.chat_id)||CASE WHEN d.thread_id IS NULL THEN '' ELSE ' › '||coalesce(t.name,'Topic '||d.thread_id::text) END,
  d.destination_review_reason,to_char(d.created_at AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.US"Z"'),d.attempt_count,
  blocked.reason IS NULL,blocked.reason,
  d.telegram_message_id IS NOT NULL AND d.telegram_deleted_at IS NULL AND NOT d.cleanup_pending
 FROM public.notification_deliveries d LEFT JOIN public.telegram_groups g ON g.chat_id=d.chat_id AND g.workspace_id=d.workspace_id
 LEFT JOIN public.telegram_group_topics t ON t.group_chat_id=g.chat_id AND t.thread_id=d.thread_id
 CROSS JOIN LATERAL(SELECT CASE
  WHEN d.entity_type IS NULL OR d.entity_id IS NULL THEN 'The source item cannot be verified.'
  WHEN NOT moc_private.notification_entity_exists(d.workspace_id,d.entity_type,d.entity_id) THEN 'This item no longer exists.'
  WHEN d.cleanup_pending THEN 'Telegram cleanup is still pending. Retry after it finishes.'
  WHEN d.telegram_message_id IS NULL AND (d.destination_review_previous_status IN ('processing','sent') OR d.last_error LIKE '%accepted without a message ID%') THEN 'The previous send outcome is unknown. Reconcile it in Telegram before resuming.'
  WHEN d.telegram_message_id IS NOT NULL AND d.telegram_deleted_at IS NULL AND NOT moc_private.notification_destination_is_current(d.workspace_id,d.scope,d.recipient_user_id,d.chat_id,d.thread_id,NULL) THEN 'The existing message destination is unavailable.'
  ELSE NULL END AS reason) blocked
 WHERE d.workspace_id=p_workspace AND d.scheduled_operation IS NULL AND d.scope='group' AND d.destination_origin='legacy_unknown'
  AND d.destination_review_reason IS NOT NULL AND (p_created_at IS NULL OR (d.created_at,d.id)<(p_created_at,p_id))
 ORDER BY d.created_at DESC,d.id DESC LIMIT 51;
END $$;
REVOKE ALL ON FUNCTION public.list_notification_destination_reviews(uuid,uuid,timestamptz,uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.list_notification_destination_reviews(uuid,uuid,timestamptz,uuid) TO moc_app;

CREATE OR REPLACE FUNCTION public.resume_explicit_notification_destination(p_actor uuid,p_workspace uuid,p_id uuid,p_chat text,p_thread bigint) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
DECLARE d public.notification_deliveries; creator uuid;
BEGIN
 IF moc_private.actor_id() IS DISTINCT FROM p_actor OR NOT EXISTS(SELECT 1 FROM public.workspace_users w JOIN public.roles r ON r.id=w.role_id WHERE w.workspace_id=p_workspace AND w.user_id=p_actor AND r.can_read) THEN RAISE EXCEPTION 'Not authorised' USING ERRCODE='42501'; END IF;
 SELECT * INTO d FROM public.notification_deliveries WHERE id=p_id AND workspace_id=p_workspace FOR UPDATE;
 IF d.entity_type='stream' THEN SELECT created_by INTO creator FROM public.streams WHERE public.streams.id=d.entity_id AND workspace_id=p_workspace;
 ELSIF d.entity_type='meeting' THEN SELECT created_by INTO creator FROM public.zoom_meetings WHERE public.zoom_meetings.id=d.entity_id AND workspace_id=p_workspace;
 ELSE RAISE EXCEPTION 'This notification cannot be resumed through a creation notification'; END IF;
 IF NOT EXISTS(SELECT 1 FROM public.workspace_users w JOIN public.roles r ON r.id=w.role_id WHERE w.workspace_id=p_workspace AND w.user_id=p_actor AND r.can_read) THEN RAISE EXCEPTION 'Not authorised' USING ERRCODE='42501'; END IF;
 IF creator IS NULL OR (creator<>p_actor AND NOT EXISTS(SELECT 1 FROM public.workspace_users w JOIN public.roles r ON r.id=w.role_id WHERE w.workspace_id=p_workspace AND w.user_id=p_actor AND r.can_create)) THEN RAISE EXCEPTION 'Not authorised' USING ERRCODE='42501'; END IF;
 RETURN moc_private.resume_notification_destination_row(p_workspace,p_id,p_chat,p_thread);
END $$;
REVOKE ALL ON FUNCTION public.resume_explicit_notification_destination(uuid,uuid,uuid,text,bigint) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.resume_explicit_notification_destination(uuid,uuid,uuid,text,bigint) TO moc_app;

CREATE OR REPLACE FUNCTION moc_private.resume_notification_destination_row(p_workspace uuid,p_id uuid,p_chat text,p_thread bigint) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
DECLARE d public.notification_deliveries;
BEGIN
 SELECT * INTO d FROM public.notification_deliveries WHERE id=p_id AND workspace_id=p_workspace FOR UPDATE;
 IF NOT FOUND OR d.scheduled_operation IS NOT NULL OR d.scope<>'group' THEN RAISE EXCEPTION 'Notification review not found'; END IF;
 IF p_thread IS NOT NULL AND p_thread NOT BETWEEN 1 AND 9007199254740991 THEN RAISE EXCEPTION 'Invalid Telegram topic identifier'; END IF;
 IF NOT moc_private.notification_destination_is_current(p_workspace,'group',NULL,p_chat,p_thread,NULL) THEN RAISE EXCEPTION 'Choose a current active Telegram group and open topic'; END IF;
 IF d.entity_type IS NULL OR d.entity_id IS NULL THEN RAISE EXCEPTION 'The source item cannot be verified'; END IF;
 IF NOT moc_private.notification_entity_exists(p_workspace,d.entity_type,d.entity_id) THEN RAISE EXCEPTION 'This item no longer exists'; END IF;
 IF d.destination_reviewed_at IS NOT NULL AND d.destination_origin='explicit' THEN
  IF d.chat_id IS DISTINCT FROM p_chat OR d.thread_id IS DISTINCT FROM p_thread THEN RAISE EXCEPTION 'This notification was already resolved to another destination'; END IF;
  RETURN jsonb_build_object('id',d.id,'eventKey',d.event_key,'status',d.status,'shouldDispatch',d.status='pending');
 END IF;
 IF d.destination_origin<>'legacy_unknown' OR d.destination_review_reason IS NULL THEN RAISE EXCEPTION 'This notification does not need destination review'; END IF;
 IF d.cleanup_pending THEN RAISE EXCEPTION 'Telegram cleanup is still pending; retry after it finishes'; END IF;
 IF d.telegram_message_id IS NULL AND (d.destination_review_previous_status IN ('processing','sent') OR d.last_error LIKE '%accepted without a message ID%') THEN
  RAISE EXCEPTION 'The previous send outcome is unknown; reconcile it in Telegram before resuming';
 END IF;
 IF d.telegram_message_id IS NOT NULL AND d.telegram_deleted_at IS NULL THEN
  IF d.chat_id IS DISTINCT FROM p_chat OR d.thread_id IS DISTINCT FROM p_thread THEN RAISE EXCEPTION 'An existing message can only be approved in its original destination'; END IF;
  UPDATE public.notification_deliveries SET destination_origin='explicit',destination_review_reason=NULL,destination_reviewed_at=now(),cancelled_at=NULL WHERE id=d.id;
  RETURN jsonb_build_object('id',d.id,'eventKey',d.event_key,'status','sent','shouldDispatch',false);
 END IF;
 IF EXISTS(SELECT 1 FROM public.notification_deliveries other WHERE other.event_key=d.event_key AND other.destination_key=format('group:%s:%s',p_chat,coalesce(p_thread::text,'main')) AND other.id<>d.id) THEN
  RAISE EXCEPTION 'This event already has a delivery to that destination';
 END IF;
 UPDATE public.notification_deliveries SET destination_origin='explicit',destination_review_reason=NULL,destination_reviewed_at=now(),
  route_id=NULL,chat_id=p_chat,thread_id=p_thread,destination_key=format('group:%s:%s',p_chat,coalesce(p_thread::text,'main')),
  status='pending',next_attempt_at=now(),cancelled_at=NULL,cleanup_pending=false,telegram_deleted_at=NULL,telegram_message_id=NULL,sent_at=NULL WHERE id=d.id;
 RETURN jsonb_build_object('id',d.id,'eventKey',d.event_key,'status','pending','shouldDispatch',true);
END $$;
REVOKE ALL ON FUNCTION moc_private.resume_notification_destination_row(uuid,uuid,text,bigint) FROM PUBLIC;

CREATE OR REPLACE FUNCTION public.resume_notification_destination_review(p_actor uuid,p_workspace uuid,p_id uuid,p_chat text,p_thread bigint) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
BEGIN
 IF NOT moc_private.notification_actor_can_review(p_actor,p_workspace) THEN RAISE EXCEPTION 'Not authorised' USING ERRCODE='42501'; END IF;
 -- Check after the row lock as well, so permission revocation while waiting is respected.
 PERFORM id FROM public.notification_deliveries WHERE id=p_id AND workspace_id=p_workspace FOR UPDATE;
 IF NOT moc_private.notification_actor_can_review(p_actor,p_workspace) THEN RAISE EXCEPTION 'Not authorised' USING ERRCODE='42501'; END IF;
 RETURN moc_private.resume_notification_destination_row(p_workspace,p_id,p_chat,p_thread);
END $$;
REVOKE ALL ON FUNCTION public.resume_notification_destination_review(uuid,uuid,uuid,text,bigint) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.resume_notification_destination_review(uuid,uuid,uuid,text,bigint) TO moc_app;
