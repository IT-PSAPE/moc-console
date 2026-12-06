-- Run as the same migration owner after migrate-platform.sh --apply.
-- Roles are created without LOGIN and no password or secret lives in Git.
DO $roles$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname IN ('moc_runtime','moc_auth_runtime')) THEN
    RAISE EXCEPTION 'Service role already exists; review existing privileges before changing it';
  END IF;

  CREATE ROLE moc_runtime NOLOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT NOBYPASSRLS;
  CREATE ROLE moc_auth_runtime NOLOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT NOBYPASSRLS;
  EXECUTE format('GRANT CONNECT ON DATABASE %I TO moc_runtime, moc_auth_runtime', current_database());
END;
$roles$;

GRANT moc_app, moc_public, moc_worker TO moc_runtime WITH INHERIT FALSE, SET TRUE;
GRANT USAGE ON SCHEMA moc_auth TO moc_auth_runtime;
GRANT SELECT, INSERT, UPDATE, DELETE ON moc_auth."user", moc_auth.account,
  moc_auth.session, moc_auth.verification TO moc_auth_runtime;
ALTER ROLE moc_auth_runtime SET search_path = moc_auth, public;
