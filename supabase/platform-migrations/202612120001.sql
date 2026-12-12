-- Install the roster and session-aware audit triggers before the API rollout.
SET LOCAL lock_timeout = '5s';
SELECT pg_catalog.pg_advisory_xact_lock(443780912, 1);

DO $guard$
BEGIN
  IF NOT EXISTS (SELECT FROM moc_migrations.applied WHERE version = '202612080001') THEN
    RAISE EXCEPTION 'Supabase platform migration 202612080001 is required';
  END IF;
END;
$guard$;

\ir ../../neon/database/item-discussion-checklist-sessions.sql
\ir ../../neon/database/checklist-members.sql

DROP POLICY IF EXISTS moc_worker_access ON public.checklist_members;
CREATE POLICY moc_worker_access ON public.checklist_members TO moc_worker USING (true) WITH CHECK (true);

REVOKE ALL ON TABLE public.checklist_members FROM anon, authenticated, service_role, authenticator;
REVOKE ALL ON FUNCTION
  moc_private.checklist_member_scope(),
  moc_private.add_checklist_assignee_to_roster(),
  moc_private.record_checklist_member_activity()
  FROM anon, authenticated, service_role, authenticator;

INSERT INTO moc_migrations.applied (version) VALUES ('202612120001') ON CONFLICT DO NOTHING;
