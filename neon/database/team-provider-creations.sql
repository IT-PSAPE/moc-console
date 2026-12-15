-- A provider creation is saved with its form values before the provider call.
-- Every member who can create sees it and can retry or dismiss it, so one
-- failed request never blocks its starter or hides from the team.
ALTER TABLE public.provider_create_attempts ADD COLUMN IF NOT EXISTS draft jsonb;
ALTER TABLE public.provider_create_attempts DROP CONSTRAINT IF EXISTS provider_create_attempts_draft_check;
ALTER TABLE public.provider_create_attempts ADD CONSTRAINT provider_create_attempts_draft_check
  CHECK (draft IS NULL OR (jsonb_typeof(draft) = 'object' AND pg_column_size(draft) <= 65536));

DROP INDEX IF EXISTS public.provider_create_attempts_unfinished;
CREATE INDEX IF NOT EXISTS provider_create_attempts_open
  ON public.provider_create_attempts(workspace_id, created_at DESC) WHERE stage NOT IN ('complete', 'reviewed');

DROP POLICY IF EXISTS provider_create_attempts_read ON public.provider_create_attempts;
CREATE POLICY provider_create_attempts_read ON public.provider_create_attempts FOR SELECT TO moc_app
  USING (workspace_id = nullif(current_setting('moc.workspace_id', true), '')::uuid AND moc_private.current_user_can(workspace_id, 'can_create'));
DROP POLICY IF EXISTS provider_create_attempts_update ON public.provider_create_attempts;
CREATE POLICY provider_create_attempts_update ON public.provider_create_attempts FOR UPDATE TO moc_app
  USING (workspace_id = nullif(current_setting('moc.workspace_id', true), '')::uuid AND moc_private.current_user_can(workspace_id, 'can_create'))
  WITH CHECK (workspace_id = nullif(current_setting('moc.workspace_id', true), '')::uuid AND moc_private.current_user_can(workspace_id, 'can_create'));

CREATE OR REPLACE FUNCTION moc_private.protect_provider_create_attempt()
RETURNS trigger LANGUAGE plpgsql SET search_path = '' AS $$
BEGIN
  IF (NEW.id,NEW.local_id,NEW.workspace_id,NEW.created_by,NEW.provider,NEW.fingerprint,NEW.draft,NEW.created_at)
     IS DISTINCT FROM (OLD.id,OLD.local_id,OLD.workspace_id,OLD.created_by,OLD.provider,OLD.fingerprint,OLD.draft,OLD.created_at)
     OR NEW.revision <> OLD.revision + 1 THEN
    RAISE EXCEPTION 'Creation identity and revision are immutable' USING ERRCODE='23514';
  END IF;
  -- A reconnect may move a creation to the new connection only before the
  -- provider knows any part of it.
  IF NEW.generation IS DISTINCT FROM OLD.generation
     AND (OLD.remote_ids <> '{}'::jsonb OR OLD.stage NOT IN ('ready','remote','unconfirmed') OR NEW.stage <> OLD.stage) THEN
    RAISE EXCEPTION 'Creation identity and revision are immutable' USING ERRCODE='23514';
  END IF;
  IF NOT (CASE OLD.stage
    WHEN 'ready' THEN NEW.stage IN ('creating','ready','reviewed')
    WHEN 'creating' THEN NEW.stage IN ('remote','unconfirmed') OR (NEW.stage='reviewed' AND OLD.updated_at < now()-interval '30 seconds')
    WHEN 'remote' THEN NEW.stage IN ('creating','remote','persisting','unconfirmed','ready','reviewed')
    WHEN 'persisting' THEN NEW.stage IN ('persisting','complete','ready','reviewed')
    WHEN 'complete' THEN NEW.stage IN ('complete','persisting','reviewed')
    WHEN 'unconfirmed' THEN NEW.stage IN ('unconfirmed','creating','remote','ready','reviewed')
    WHEN 'reviewed' THEN NEW.stage='reviewed'
    ELSE false END) THEN
    RAISE EXCEPTION 'Invalid creation outcome transition' USING ERRCODE='23514';
  END IF;
  IF NEW.remote_ids IS DISTINCT FROM OLD.remote_ids AND NOT (NEW.stage='ready' AND NEW.remote_ids='{}'::jsonb)
     AND EXISTS (SELECT 1 FROM jsonb_each(OLD.remote_ids) old_id WHERE NEW.remote_ids->old_id.key IS DISTINCT FROM old_id.value) THEN
    RAISE EXCEPTION 'Known provider identities cannot be replaced' USING ERRCODE='23514';
  END IF;
  RETURN NEW;
END
$$;
REVOKE ALL ON FUNCTION moc_private.protect_provider_create_attempt() FROM PUBLIC;

-- The member who finishes a creation inserts its record, so the chosen
-- destinations belong to the creation itself, not to whoever started it.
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
    AND attempt.provider = p_provider
    AND attempt.remote_ids->(CASE p_provider WHEN 'youtube' THEN 'broadcastId' ELSE 'meetingId' END) = to_jsonb(p_provider_id)
    AND attempt.stage IN ('persisting', 'complete')
    AND attempt.notify_destinations IS NOT NULL
$$;
REVOKE ALL ON FUNCTION moc_private.provider_creation_notification_choice(uuid,uuid,uuid,text,text) FROM PUBLIC;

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
      AND attempt.local_id IS DISTINCT FROM NEW.id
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
