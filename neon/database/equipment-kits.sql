-- Saved booking presets use equipment labels and never allocate inventory.
CREATE OR REPLACE FUNCTION moc_private.valid_equipment_kit_quantities(p_quantities jsonb) RETURNS boolean
LANGUAGE sql IMMUTABLE SET search_path = pg_catalog
AS $$
  SELECT CASE WHEN jsonb_typeof(p_quantities) = 'object' THEN
    p_quantities <> '{}'::jsonb
    AND NOT EXISTS (
      SELECT 1 FROM jsonb_each(p_quantities) AS entry(key, value)
      WHERE entry.key NOT IN ('Wireless Microphone', 'Speaker', 'Mixer', 'Extension cable wheel', 'HDMI cable (5m)', 'Camera', 'Wired Microphone', 'Multi-plug', 'Projector')
        OR jsonb_typeof(entry.value) <> 'number' OR entry.value::text !~ '^[1-9][0-9]?$'
    )
  ELSE false END;
$$;
REVOKE ALL ON FUNCTION moc_private.valid_equipment_kit_quantities(jsonb) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION moc_private.valid_equipment_kit_quantities(jsonb) TO moc_app;

CREATE TABLE IF NOT EXISTS public.equipment_kits (
  id uuid NOT NULL,
  workspace_id uuid NOT NULL REFERENCES public.workspaces(id) ON DELETE CASCADE,
  name text NOT NULL CHECK (name = btrim(name) AND char_length(name) BETWEEN 1 AND 120),
  quantities jsonb NOT NULL CHECK (moc_private.valid_equipment_kit_quantities(quantities)),
  updated_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  PRIMARY KEY (workspace_id, id)
);
CREATE UNIQUE INDEX IF NOT EXISTS equipment_kits_workspace_name ON public.equipment_kits (workspace_id, lower(name));

ALTER TABLE public.equipment_kits ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.equipment_kits FROM PUBLIC, moc_public;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.equipment_kits TO moc_app;

DROP POLICY IF EXISTS equipment_kits_select ON public.equipment_kits;
CREATE POLICY equipment_kits_select ON public.equipment_kits FOR SELECT TO moc_app
  USING (workspace_id = nullif(current_setting('moc.workspace_id', true), '')::uuid AND moc_private.current_user_can(workspace_id, 'can_read'));
DROP POLICY IF EXISTS equipment_kits_insert ON public.equipment_kits;
CREATE POLICY equipment_kits_insert ON public.equipment_kits FOR INSERT TO moc_app
  WITH CHECK (workspace_id = nullif(current_setting('moc.workspace_id', true), '')::uuid AND moc_private.current_user_can(workspace_id, 'can_create'));
DROP POLICY IF EXISTS equipment_kits_update ON public.equipment_kits;
CREATE POLICY equipment_kits_update ON public.equipment_kits FOR UPDATE TO moc_app
  USING (workspace_id = nullif(current_setting('moc.workspace_id', true), '')::uuid AND moc_private.current_user_can(workspace_id, 'can_update'))
  WITH CHECK (workspace_id = nullif(current_setting('moc.workspace_id', true), '')::uuid AND moc_private.current_user_can(workspace_id, 'can_update'));
DROP POLICY IF EXISTS equipment_kits_delete ON public.equipment_kits;
CREATE POLICY equipment_kits_delete ON public.equipment_kits FOR DELETE TO moc_app
  USING (workspace_id = nullif(current_setting('moc.workspace_id', true), '')::uuid AND moc_private.current_user_can(workspace_id, 'can_delete'));

DROP TRIGGER IF EXISTS equipment_kits_touch_version ON public.equipment_kits;
CREATE TRIGGER equipment_kits_touch_version BEFORE UPDATE ON public.equipment_kits
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

ALTER TABLE moc_private.entity_creation_receipts DROP CONSTRAINT IF EXISTS entity_creation_receipts_kind_check;
ALTER TABLE moc_private.entity_creation_receipts ADD CONSTRAINT entity_creation_receipts_kind_check
  CHECK (kind IN ('equipment', 'checklist-template', 'checklist-run', 'broadcast', 'daily-quote', 'equipment-kit'));

CREATE OR REPLACE FUNCTION public.public_list_equipment_kits(p_workspace_id uuid)
RETURNS TABLE(id uuid, name text, quantities jsonb)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog
AS $$
  SELECT kit.id, kit.name, kit.quantities FROM public.equipment_kits AS kit
  WHERE kit.workspace_id = p_workspace_id
  ORDER BY lower(kit.name), kit.id;
$$;
REVOKE ALL ON FUNCTION public.public_list_equipment_kits(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.public_list_equipment_kits(uuid) TO moc_public;
