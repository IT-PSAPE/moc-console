DO $verify$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_catalog.pg_roles
    WHERE rolname IN ('moc_worker','moc_public','moc_app') AND rolbypassrls) THEN
    RAISE EXCEPTION 'MoC roles must use explicit row policies on Supabase Postgres';
  END IF;

  IF EXISTS (
    SELECT 1 FROM pg_catalog.pg_roles r
    CROSS JOIN pg_catalog.pg_class c
    JOIN pg_catalog.pg_namespace n ON n.oid = c.relnamespace
    WHERE r.rolname IN ('anon','authenticated','service_role','authenticator')
      AND n.nspname IN ('public','moc_auth','moc_private','moc_migrations')
      AND c.relkind IN ('r','p','v','m','f')
      AND has_table_privilege(r.oid, c.oid, 'SELECT,INSERT,UPDATE,DELETE')
  ) THEN
    RAISE EXCEPTION 'Supabase API roles must not have direct access to MoC data';
  END IF;

  IF EXISTS (
    SELECT 1 FROM pg_catalog.pg_roles r
    CROSS JOIN pg_catalog.pg_proc p
    JOIN pg_catalog.pg_namespace n ON n.oid = p.pronamespace
    WHERE r.rolname IN ('anon','authenticated','service_role','authenticator')
      AND n.nspname IN ('public','moc_auth','moc_private','moc_migrations')
      AND NOT EXISTS (
        SELECT 1 FROM pg_catalog.pg_depend d
        WHERE d.classid = 'pg_catalog.pg_proc'::regclass AND d.objid = p.oid AND d.deptype = 'e'
      )
      AND has_function_privilege(r.oid, p.oid, 'EXECUTE')
  ) THEN
    RAISE EXCEPTION 'Supabase API roles must not call MoC database functions';
  END IF;

  IF EXISTS (
    SELECT 1 FROM pg_catalog.pg_class c
    JOIN pg_catalog.pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname IN ('public','moc_private') AND c.relkind IN ('r','p')
      AND c.relrowsecurity
      AND NOT EXISTS (
        SELECT 1 FROM pg_catalog.pg_policy p
        WHERE p.polrelid = c.oid AND p.polname = 'moc_worker_access'
          AND p.polroles = ARRAY['moc_worker'::regrole::oid]
      )
  ) THEN
    RAISE EXCEPTION 'A protected table lacks an explicit worker policy';
  END IF;

  IF NOT EXISTS (SELECT 1 FROM moc_migrations.applied WHERE version = '202612060001') THEN
    RAISE EXCEPTION 'Platform migration 202612060001 was not recorded';
  END IF;

  IF NOT EXISTS (SELECT 1 FROM moc_migrations.applied WHERE version = '202612060002')
    OR to_regclass('public.equipment_kits') IS NULL
    OR to_regclass('moc_private.booking_partial_handovers') IS NULL
    OR to_regprocedure('public.approve_partial_booking_checkout(uuid,uuid,timestamptz,jsonb)') IS NULL
    OR to_regprocedure('public.set_booking_substitution(uuid,uuid,uuid,text,timestamptz)') IS NULL
  THEN
    RAISE EXCEPTION 'Platform migration 202612060002 is incomplete';
  END IF;

  IF NOT EXISTS (SELECT FROM moc_migrations.applied WHERE version = '202612080001')
    OR NOT EXISTS (SELECT FROM pg_catalog.pg_attribute WHERE attrelid='public.scheduled_message_schedules'::regclass AND attname='event_starts_at' AND NOT attisdropped)
    OR NOT EXISTS (SELECT FROM pg_catalog.pg_attribute WHERE attrelid='public.scheduled_message_occurrences'::regclass AND attname='event_on_override' AND NOT attisdropped)
  THEN
    RAISE EXCEPTION 'Platform migration 202612080001 is incomplete';
  END IF;

  IF NOT EXISTS (SELECT FROM moc_migrations.applied WHERE version = '202612120001')
    OR to_regclass('public.checklist_members') IS NULL
    OR NOT EXISTS (SELECT FROM pg_catalog.pg_attribute
      WHERE attrelid = 'public.item_activity'::regclass AND attname = 'activity_session_id' AND NOT attisdropped)
    OR NOT EXISTS (SELECT FROM pg_catalog.pg_trigger
      WHERE tgrelid = 'public.checklist_item_assignees'::regclass AND tgname = 'checklist_assignee_adds_roster_member' AND tgenabled <> 'D')
  THEN
    RAISE EXCEPTION 'Platform migration 202612120001 is incomplete';
  END IF;

  IF NOT EXISTS (SELECT FROM moc_migrations.applied WHERE version = '202612150001')
    OR NOT EXISTS (SELECT FROM pg_catalog.pg_attribute
      WHERE attrelid = 'public.provider_create_attempts'::regclass AND attname = 'draft' AND NOT attisdropped)
    OR to_regclass('public.provider_create_attempts_unfinished') IS NOT NULL
  THEN
    RAISE EXCEPTION 'Platform migration 202612150001 is incomplete';
  END IF;
END;
$verify$;
