-- The caller runs this upgrade in a single transaction.
SET LOCAL lock_timeout = '5s';
SELECT pg_catalog.pg_advisory_xact_lock(443780912, 1);

DO $guard$
BEGIN
  IF to_regclass('moc_migrations.applied') IS NULL THEN
    RAISE EXCEPTION 'Install the Supabase platform baseline before upgrading';
  END IF;
  IF NOT EXISTS (SELECT FROM moc_migrations.applied WHERE version = '202612060001') THEN
    RAISE EXCEPTION 'Supabase platform migration 202612060001 is required';
  END IF;
END;
$guard$;

\ir ../../neon/database/booking-fulfillment.sql
\ir ../../neon/database/equipment-kits.sql

DROP POLICY IF EXISTS moc_worker_access ON public.equipment_kits;
CREATE POLICY moc_worker_access ON public.equipment_kits TO moc_worker USING (true) WITH CHECK (true);

REVOKE ALL ON TABLE public.equipment_kits, moc_private.booking_partial_handovers
  FROM anon, authenticated, service_role, authenticator;
REVOKE ALL ON FUNCTION
  public.public_list_equipment_kits(uuid),
  public.approve_partial_booking_checkout(uuid, uuid, timestamptz, jsonb),
  public.set_booking_substitution(uuid, uuid, uuid, text, timestamptz),
  moc_private.valid_equipment_kit_quantities(jsonb),
  moc_private.booking_shortages(uuid, text[], jsonb, text),
  moc_private.protect_booking_handover()
  FROM anon, authenticated, service_role, authenticator;

INSERT INTO moc_migrations.applied (version) VALUES ('202612060002') ON CONFLICT DO NOTHING;
