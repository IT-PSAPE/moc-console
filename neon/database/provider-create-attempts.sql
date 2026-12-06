-- Durable receipts describe provider outcomes; they do not invent provider idempotency.
CREATE TABLE IF NOT EXISTS public.provider_create_attempts (
  id uuid PRIMARY KEY,
  local_id uuid NOT NULL,
  workspace_id uuid NOT NULL REFERENCES public.workspaces(id) ON DELETE CASCADE,
  created_by uuid NOT NULL REFERENCES public.users(id),
  provider text NOT NULL CHECK (provider IN ('youtube','zoom')),
  generation uuid NOT NULL,
  fingerprint text NOT NULL,
  stage text NOT NULL DEFAULT 'ready' CHECK (stage IN ('ready','creating','remote','persisting','complete','unconfirmed','reviewed')),
  operation text,
  remote_ids jsonb NOT NULL DEFAULT '{}',
  message text,
  revision integer NOT NULL DEFAULT 1,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS provider_create_attempts_unfinished ON public.provider_create_attempts(workspace_id,created_by,provider) WHERE stage <> 'reviewed';
ALTER TABLE public.provider_create_attempts ENABLE ROW LEVEL SECURITY;
GRANT SELECT, INSERT, UPDATE ON public.provider_create_attempts TO moc_app;
DROP POLICY IF EXISTS provider_create_attempts_read ON public.provider_create_attempts;
CREATE POLICY provider_create_attempts_read ON public.provider_create_attempts FOR SELECT TO moc_app USING (workspace_id=nullif(current_setting('moc.workspace_id',true),'')::uuid AND created_by=moc_private.actor_id() AND moc_private.current_user_can(workspace_id,'can_create'));
DROP POLICY IF EXISTS provider_create_attempts_insert ON public.provider_create_attempts;
CREATE POLICY provider_create_attempts_insert ON public.provider_create_attempts FOR INSERT TO moc_app WITH CHECK (workspace_id=nullif(current_setting('moc.workspace_id',true),'')::uuid AND created_by=moc_private.actor_id() AND moc_private.current_user_can(workspace_id,'can_create'));
DROP POLICY IF EXISTS provider_create_attempts_update ON public.provider_create_attempts;
CREATE POLICY provider_create_attempts_update ON public.provider_create_attempts FOR UPDATE TO moc_app USING (workspace_id=nullif(current_setting('moc.workspace_id',true),'')::uuid AND created_by=moc_private.actor_id() AND moc_private.current_user_can(workspace_id,'can_create')) WITH CHECK (workspace_id=nullif(current_setting('moc.workspace_id',true),'')::uuid AND created_by=moc_private.actor_id() AND moc_private.current_user_can(workspace_id,'can_create'));

CREATE OR REPLACE FUNCTION moc_private.protect_provider_create_attempt()
RETURNS trigger LANGUAGE plpgsql SET search_path = '' AS $$
BEGIN
  IF (NEW.id,NEW.local_id,NEW.workspace_id,NEW.created_by,NEW.provider,NEW.generation,NEW.fingerprint,NEW.created_at)
     IS DISTINCT FROM (OLD.id,OLD.local_id,OLD.workspace_id,OLD.created_by,OLD.provider,OLD.generation,OLD.fingerprint,OLD.created_at)
     OR NEW.revision <> OLD.revision + 1 THEN
    RAISE EXCEPTION 'Creation identity and revision are immutable' USING ERRCODE='23514';
  END IF;
  IF NOT (CASE OLD.stage
    WHEN 'ready' THEN NEW.stage IN ('creating','ready','reviewed')
    WHEN 'creating' THEN NEW.stage IN ('remote','unconfirmed') OR (NEW.stage='reviewed' AND OLD.updated_at < now()-interval '30 seconds')
    WHEN 'remote' THEN NEW.stage IN ('creating','remote','persisting','unconfirmed','ready','reviewed')
    WHEN 'persisting' THEN NEW.stage IN ('persisting','complete','ready','reviewed')
    WHEN 'complete' THEN NEW.stage IN ('complete','persisting','reviewed')
    WHEN 'unconfirmed' THEN NEW.stage IN ('unconfirmed','reviewed')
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
DROP TRIGGER IF EXISTS protect_provider_create_attempt ON public.provider_create_attempts;
CREATE TRIGGER protect_provider_create_attempt BEFORE UPDATE ON public.provider_create_attempts FOR EACH ROW EXECUTE FUNCTION moc_private.protect_provider_create_attempt();
