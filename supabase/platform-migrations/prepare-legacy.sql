-- This marker is installed only by an empty-target bootstrap. Application
-- roles have no access. The importer records its receipt inside its transaction.
CREATE SCHEMA moc_import_stage;
REVOKE ALL ON SCHEMA moc_import_stage FROM PUBLIC;
CREATE TABLE moc_import_stage.snapshot_receipt (
  singleton boolean PRIMARY KEY DEFAULT true CHECK (singleton),
  digest text NOT NULL CHECK (digest ~ '^[a-f0-9]{64}$'),
  imported_at timestamptz NOT NULL DEFAULT now()
);
REVOKE ALL ON TABLE moc_import_stage.snapshot_receipt FROM PUBLIC;

-- Legacy requests have an explicit priority absent from the new UI contract.
-- Preserve the exact source enum values; new requests need not set a priority.
CREATE TYPE public.request_priority AS ENUM ('low', 'medium', 'high', 'urgent');
ALTER TABLE public.requests ADD COLUMN priority public.request_priority;
