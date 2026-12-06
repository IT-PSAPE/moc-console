-- Run after 20-domain-final.sql. All manager removals share a workspace lock;
-- permission checks must happen after waiting for that lock.
CREATE OR REPLACE FUNCTION public.protect_last_workspace_manager() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_old_can_manage boolean;
  v_new_can_manage boolean := false;
BEGIN
  PERFORM 1 FROM public.workspaces WHERE id = OLD.workspace_id FOR UPDATE;
  -- A workspace deletion cascades to memberships after the parent is gone.
  IF TG_OP = 'DELETE' AND NOT FOUND THEN RETURN OLD; END IF;

  SELECT can_manage_roles INTO v_old_can_manage FROM public.roles WHERE id = OLD.role_id;
  IF TG_OP = 'UPDATE' AND NEW.workspace_id = OLD.workspace_id THEN
    SELECT can_manage_roles INTO v_new_can_manage FROM public.roles WHERE id = NEW.role_id;
  END IF;

  IF coalesce(v_old_can_manage, false) AND NOT coalesce(v_new_can_manage, false) AND NOT EXISTS (
    SELECT 1 FROM public.workspace_users AS other_membership
    JOIN public.roles AS other_role ON other_role.id = other_membership.role_id
    WHERE other_membership.workspace_id = OLD.workspace_id
      AND other_membership.user_id <> OLD.user_id AND other_role.can_manage_roles
  ) THEN
    RAISE EXCEPTION 'A workspace must retain at least one role manager';
  END IF;
  IF TG_OP = 'DELETE' THEN RETURN OLD; END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS workspace_users_protect_last_manager ON public.workspace_users;
CREATE TRIGGER workspace_users_protect_last_manager
BEFORE DELETE OR UPDATE OF role_id, workspace_id ON public.workspace_users
FOR EACH ROW EXECUTE FUNCTION public.protect_last_workspace_manager();

CREATE OR REPLACE FUNCTION public.set_workspace_member_role(p_workspace_id uuid, p_user_id uuid, p_role_id uuid) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  PERFORM 1 FROM public.workspaces WHERE id = p_workspace_id FOR UPDATE;
  IF NOT moc_private.current_user_can(p_workspace_id, 'can_manage_roles') THEN
    RAISE EXCEPTION 'Insufficient workspace permission' USING ERRCODE = '42501';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.roles WHERE id = p_role_id) THEN
    RAISE EXCEPTION 'Role not found';
  END IF;
  UPDATE public.workspace_users SET role_id = p_role_id
  WHERE workspace_id = p_workspace_id AND user_id = p_user_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'Workspace member not found'; END IF;
END;
$$;

