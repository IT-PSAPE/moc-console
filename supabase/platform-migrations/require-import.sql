SELECT pg_catalog.pg_advisory_xact_lock(443780912, 1);
DO $guard$
BEGIN
  IF to_regclass('moc_migrations.applied') IS NOT NULL THEN
    RAISE EXCEPTION 'This target is already finalized';
  END IF;
  IF to_regclass('moc_import_stage.snapshot_receipt') IS NULL THEN
    RAISE EXCEPTION 'This target was not prepared for a legacy import';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM moc_import_stage.snapshot_receipt WHERE singleton) THEN
    RAISE EXCEPTION 'Import and verify a source snapshot before finalizing';
  END IF;
END;
$guard$;
