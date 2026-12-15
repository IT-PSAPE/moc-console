-- Save provider creations before the provider call and share them with every
-- member who can create. Apply before deploying the API that lists them.
SET LOCAL lock_timeout = '5s';
SELECT pg_catalog.pg_advisory_xact_lock(443780912, 1);

DO $guard$
BEGIN
  IF NOT EXISTS (SELECT FROM moc_migrations.applied WHERE version = '202612120001') THEN
    RAISE EXCEPTION 'Supabase platform migration 202612120001 is required';
  END IF;
END;
$guard$;

\ir ../../neon/database/team-provider-creations.sql

REVOKE ALL ON FUNCTION
  moc_private.protect_provider_create_attempt(),
  moc_private.provider_creation_notification_choice(uuid,uuid,uuid,text,text),
  moc_private.defer_pending_provider_adoption()
  FROM anon, authenticated, service_role, authenticator;

-- Earlier per-person receipts have no saved form values to retry and only
-- block their starters. Provider items they reached are adopted by sync.
-- A request still in flight (updated in the last 30 seconds) is left alone,
-- and so is any later run of this file.
UPDATE public.provider_create_attempts
SET stage = 'reviewed', revision = revision + 1, updated_at = clock_timestamp()
WHERE draft IS NULL
  AND stage <> 'reviewed'
  AND NOT (stage IN ('creating', 'remote', 'persisting') AND updated_at >= now() - interval '30 seconds')
  AND NOT EXISTS (SELECT FROM moc_migrations.applied WHERE version = '202612150001');

INSERT INTO moc_migrations.applied (version) VALUES ('202612150001') ON CONFLICT DO NOTHING;
