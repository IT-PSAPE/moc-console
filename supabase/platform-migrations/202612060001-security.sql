-- Match the previous worker's reach where it has table grants, without
-- granting a managed PostgreSQL login the cluster-wide BYPASSRLS privilege.
DO $worker$
DECLARE
  relation record;
BEGIN
  FOR relation IN
    SELECT n.nspname AS schema_name, c.relname AS table_name
    FROM pg_catalog.pg_class c
    JOIN pg_catalog.pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname IN ('public','moc_private')
      AND c.relkind IN ('r','p') AND c.relrowsecurity
  LOOP
    EXECUTE format('CREATE POLICY moc_worker_access ON %I.%I TO moc_worker USING (true) WITH CHECK (true)',
      relation.schema_name, relation.table_name);
  END LOOP;
END;
$worker$;

CREATE SCHEMA moc_migrations;
REVOKE ALL ON SCHEMA moc_migrations FROM PUBLIC;
CREATE TABLE moc_migrations.applied (version text PRIMARY KEY, applied_at timestamptz NOT NULL DEFAULT now());
INSERT INTO moc_migrations.applied (version) VALUES ('202612060001');

DO $privileges$
DECLARE
  role_name name;
  schema_name name;
BEGIN
  FOREACH schema_name IN ARRAY ARRAY['public','moc_auth','moc_private','moc_migrations']::name[]
  LOOP
    EXECUTE format('REVOKE ALL ON ALL TABLES IN SCHEMA %I FROM PUBLIC', schema_name);
    EXECUTE format('REVOKE ALL ON ALL SEQUENCES IN SCHEMA %I FROM PUBLIC', schema_name);
    EXECUTE format('REVOKE ALL ON ALL FUNCTIONS IN SCHEMA %I FROM PUBLIC', schema_name);
    FOR role_name IN SELECT rolname FROM pg_catalog.pg_roles
      WHERE rolname IN ('anon','authenticated','service_role','authenticator')
    LOOP
      EXECUTE format('REVOKE ALL ON ALL TABLES IN SCHEMA %I FROM %I', schema_name, role_name);
      EXECUTE format('REVOKE ALL ON ALL SEQUENCES IN SCHEMA %I FROM %I', schema_name, role_name);
      EXECUTE format('REVOKE ALL ON ALL FUNCTIONS IN SCHEMA %I FROM %I', schema_name, role_name);
    END LOOP;
  END LOOP;
END;
$privileges$;
