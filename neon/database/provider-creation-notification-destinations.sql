-- A null choice belongs to a legacy client. An empty array records a
-- deliberate choice to use the workspace routes.
ALTER TABLE public.provider_create_attempts ADD COLUMN IF NOT EXISTS notify_destinations jsonb;

CREATE OR REPLACE FUNCTION moc_private.validate_provider_creation_destinations() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public AS $$
DECLARE
  destination jsonb;
  thread_id numeric;
BEGIN
  IF TG_OP = 'UPDATE' THEN
    IF NEW.notify_destinations IS DISTINCT FROM OLD.notify_destinations THEN
      RAISE EXCEPTION 'Creation notification destinations are immutable' USING ERRCODE = '23514';
    END IF;
    RETURN NEW;
  END IF;
  IF NEW.notify_destinations IS NULL THEN RETURN NEW; END IF;
  IF jsonb_typeof(NEW.notify_destinations) <> 'array' THEN
    RAISE EXCEPTION 'Invalid creation notification destinations' USING ERRCODE = '23514';
  END IF;
  IF jsonb_array_length(NEW.notify_destinations) > 50 THEN
    RAISE EXCEPTION 'Invalid creation notification destinations' USING ERRCODE = '23514';
  END IF;

  FOR destination IN SELECT value FROM jsonb_array_elements(NEW.notify_destinations) LOOP
    IF jsonb_typeof(destination->'groupChatId') IS DISTINCT FROM 'string'
      OR jsonb_typeof(destination->'threadId') IS NULL
      OR jsonb_typeof(destination->'threadId') NOT IN ('number', 'null')
    THEN
      RAISE EXCEPTION 'Invalid creation notification destination' USING ERRCODE = '23514';
    END IF;
    thread_id := (destination->>'threadId')::numeric;
    IF thread_id < 1 OR thread_id > 9007199254740991 OR thread_id <> trunc(thread_id) THEN
      RAISE EXCEPTION 'Invalid creation notification topic' USING ERRCODE = '23514';
    END IF;
    IF NOT moc_private.notification_destination_is_current(
      NEW.workspace_id, 'group', NULL, destination->>'groupChatId', thread_id::bigint, NULL
    ) THEN
      RAISE EXCEPTION 'Choose active Telegram groups and open topics from this workspace';
    END IF;
  END LOOP;
  RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION moc_private.validate_provider_creation_destinations() FROM PUBLIC;
DROP TRIGGER IF EXISTS validate_provider_creation_destinations ON public.provider_create_attempts;
CREATE TRIGGER validate_provider_creation_destinations
  BEFORE INSERT OR UPDATE OF notify_destinations ON public.provider_create_attempts
  FOR EACH ROW EXECUTE FUNCTION moc_private.validate_provider_creation_destinations();

CREATE OR REPLACE FUNCTION moc_private.provider_creation_notification_choice(
  p_workspace uuid, p_entity uuid, p_creator uuid, p_provider text, p_provider_id text
) RETURNS jsonb
LANGUAGE sql STABLE SET search_path = pg_catalog, public AS $$
  SELECT jsonb_build_object('destinations', attempt.notify_destinations, 'providerDestinationsBound', true)
  FROM public.provider_create_attempts AS attempt
  JOIN moc_private.integration_oauth_lifecycles AS lifecycle USING (workspace_id, provider, generation)
  WHERE current_setting('role', true) = 'moc_app'
    AND p_creator = moc_private.actor_id()
    AND attempt.workspace_id = p_workspace
    AND attempt.local_id = p_entity
    AND attempt.created_by = p_creator
    AND attempt.provider = p_provider
    AND attempt.remote_ids->(CASE p_provider WHEN 'youtube' THEN 'broadcastId' ELSE 'meetingId' END) = to_jsonb(p_provider_id)
    AND attempt.stage IN ('persisting', 'complete')
    AND attempt.notify_destinations IS NOT NULL
$$;
REVOKE ALL ON FUNCTION moc_private.provider_creation_notification_choice(uuid,uuid,uuid,text,text) FROM PUBLIC;

CREATE OR REPLACE FUNCTION public.enqueue_stream_created_notification() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public AS $$
DECLARE
  choice jsonb;
BEGIN
  IF NEW.stream_status = 'complete' OR NEW.actual_end_time IS NOT NULL THEN RETURN NEW; END IF;
  choice := moc_private.provider_creation_notification_choice(
    NEW.workspace_id, NEW.id, NEW.created_by, 'youtube', NEW.youtube_broadcast_id
  );
  IF choice IS NULL AND NEW.stream_status <> 'live'
    AND NEW.scheduled_start_time < now() - interval '1 hour'
  THEN RETURN NEW; END IF;

  INSERT INTO public.notification_outbox (workspace_id, event_type, entity_type, entity_id, event_key, payload)
  VALUES (
    NEW.workspace_id, 'stream.created', 'stream', NEW.id, format('stream.created:%s', NEW.id),
    jsonb_build_object('title', NEW.title, 'scheduledStartTime', NEW.scheduled_start_time, 'streamUrl', NEW.stream_url)
      || coalesce(choice, '{}'::jsonb)
  ) ON CONFLICT (event_key) DO NOTHING;
  RETURN NEW;
END $$;

CREATE OR REPLACE FUNCTION public.enqueue_meeting_created_notification() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public AS $$
DECLARE
  choice jsonb;
BEGIN
  choice := moc_private.provider_creation_notification_choice(
    NEW.workspace_id, NEW.id, NEW.created_by, 'zoom', NEW.zoom_meeting_id::text
  );
  INSERT INTO public.notification_outbox (workspace_id, event_type, entity_type, entity_id, event_key, payload)
  VALUES (
    NEW.workspace_id, 'meeting.created', 'meeting', NEW.id, format('meeting.created:%s', NEW.id),
    jsonb_build_object('topic', NEW.topic, 'startTime', NEW.start_time, 'joinUrl', NEW.join_url)
      || coalesce(choice, '{}'::jsonb)
  ) ON CONFLICT (event_key) DO NOTHING;
  RETURN NEW;
END $$;

-- A legacy wake can still merge message details. It cannot change the
-- committed route choice. Destination reviews operate on delivery rows.
CREATE OR REPLACE FUNCTION moc_private.preserve_provider_creation_destinations() RETURNS trigger
LANGUAGE plpgsql SET search_path = pg_catalog, public AS $$
BEGIN
  NEW.payload := NEW.payload || jsonb_build_object(
    'providerDestinationsBound', true, 'destinations', OLD.payload->'destinations'
  );
  RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION moc_private.preserve_provider_creation_destinations() FROM PUBLIC;
DROP TRIGGER IF EXISTS preserve_provider_creation_destinations ON public.notification_outbox;
CREATE TRIGGER preserve_provider_creation_destinations BEFORE UPDATE OF payload ON public.notification_outbox
  FOR EACH ROW WHEN (OLD.payload->'providerDestinationsBound' = 'true'::jsonb)
  EXECUTE FUNCTION moc_private.preserve_provider_creation_destinations();

-- Provider sync can discover a remote resource before Console writes its row.
-- Leave a known creation with explicit destinations to its receipt. Existing
-- rows continue to reconcile through the ordinary ON CONFLICT path.
CREATE OR REPLACE FUNCTION moc_private.defer_pending_provider_adoption() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public AS $$
DECLARE
  provider_name text;
  provider_id text;
  row_preexists boolean;
BEGIN
  IF TG_TABLE_NAME = 'streams' THEN
    provider_name := 'youtube';
    provider_id := NEW.youtube_broadcast_id;
  ELSE
    provider_name := 'zoom';
    provider_id := NEW.zoom_meeting_id::text;
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM public.provider_create_attempts AS attempt
    JOIN moc_private.integration_oauth_lifecycles AS lifecycle USING (workspace_id, provider, generation)
    WHERE attempt.workspace_id = NEW.workspace_id
      AND attempt.provider = provider_name
      AND attempt.remote_ids->(CASE provider_name WHEN 'youtube' THEN 'broadcastId' ELSE 'meetingId' END) = to_jsonb(provider_id)
      AND attempt.stage IN ('creating', 'remote', 'persisting')
      AND attempt.notify_destinations <> '[]'::jsonb
      AND (attempt.local_id, attempt.created_by) IS DISTINCT FROM (NEW.id, NEW.created_by)
  ) THEN RETURN NEW; END IF;

  IF provider_name = 'youtube' THEN
    SELECT EXISTS (SELECT 1 FROM public.streams WHERE workspace_id = NEW.workspace_id AND youtube_broadcast_id = provider_id) INTO row_preexists;
  ELSE
    SELECT EXISTS (SELECT 1 FROM public.zoom_meetings WHERE workspace_id = NEW.workspace_id AND zoom_meeting_id = provider_id::bigint) INTO row_preexists;
  END IF;
  IF row_preexists THEN RETURN NEW; END IF;
  RETURN NULL;
END $$;
REVOKE ALL ON FUNCTION moc_private.defer_pending_provider_adoption() FROM PUBLIC;
DROP TRIGGER IF EXISTS defer_pending_provider_adoption ON public.streams;
CREATE TRIGGER defer_pending_provider_adoption BEFORE INSERT ON public.streams
  FOR EACH ROW EXECUTE FUNCTION moc_private.defer_pending_provider_adoption();
DROP TRIGGER IF EXISTS defer_pending_provider_adoption ON public.zoom_meetings;
CREATE TRIGGER defer_pending_provider_adoption BEFORE INSERT ON public.zoom_meetings
  FOR EACH ROW EXECUTE FUNCTION moc_private.defer_pending_provider_adoption();
