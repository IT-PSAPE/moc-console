-- Apply transactionally after 90-runtime-grants.sql. Receipts outlive deleted
-- entities so retrying a completed form can never recreate or overwrite them.
CREATE TABLE IF NOT EXISTS moc_private.entity_creation_receipts (
  workspace_id uuid NOT NULL REFERENCES public.workspaces(id) ON DELETE CASCADE,
  kind text NOT NULL,
  entity_id uuid NOT NULL,
  actor_id uuid NOT NULL,
  PRIMARY KEY (workspace_id, kind, entity_id)
);
ALTER TABLE moc_private.entity_creation_receipts DROP CONSTRAINT IF EXISTS entity_creation_receipts_kind_check;
ALTER TABLE moc_private.entity_creation_receipts ADD CONSTRAINT entity_creation_receipts_kind_check
  CHECK (kind IN ('equipment', 'checklist-template', 'checklist-run', 'broadcast', 'daily-quote', 'equipment-kit'));
REVOKE ALL ON moc_private.entity_creation_receipts FROM PUBLIC, moc_app, moc_public, moc_worker;
GRANT SELECT, INSERT ON moc_private.entity_creation_receipts TO moc_app;
ALTER TABLE moc_private.entity_creation_receipts ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS entity_creation_receipts_select ON moc_private.entity_creation_receipts;
CREATE POLICY entity_creation_receipts_select ON moc_private.entity_creation_receipts FOR SELECT TO moc_app USING (
  workspace_id = nullif(current_setting('moc.workspace_id', true), '')::uuid
  AND actor_id = moc_private.actor_id()
  AND moc_private.current_user_can(workspace_id, CASE WHEN kind = 'daily-quote' THEN 'can_manage_roles' ELSE 'can_create' END)
);
DROP POLICY IF EXISTS entity_creation_receipts_insert ON moc_private.entity_creation_receipts;
CREATE POLICY entity_creation_receipts_insert ON moc_private.entity_creation_receipts FOR INSERT TO moc_app WITH CHECK (
  workspace_id = nullif(current_setting('moc.workspace_id', true), '')::uuid
  AND actor_id = moc_private.actor_id()
  AND moc_private.current_user_can(workspace_id, CASE WHEN kind = 'daily-quote' THEN 'can_manage_roles' ELSE 'can_create' END)
);
