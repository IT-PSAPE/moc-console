-- An invitation may name the role the person receives when they join.
-- Roles are global rows shared by every workspace, so the reference needs no
-- workspace-consistency check. A NULL role_id keeps the earlier behaviour:
-- the invitee joins as viewer. Existing rows are left NULL.
ALTER TABLE public.workspace_invitations
  ADD COLUMN IF NOT EXISTS role_id uuid REFERENCES public.roles(id) ON DELETE RESTRICT;
