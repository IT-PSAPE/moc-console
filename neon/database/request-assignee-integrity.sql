-- Run after 20-domain-final.sql. Existing duplicates are repaired only when
-- that request/user is edited, so the selected duty comes from the user's intent.
CREATE OR REPLACE FUNCTION public.set_request_assignee(p_workspace_id uuid, p_request_id uuid, p_user_id uuid, p_duty text)
RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_assignment public.request_assignees%ROWTYPE;
  v_removed integer;
BEGIN
  IF p_duty IS NULL THEN RAISE EXCEPTION 'Duty must be provided' USING ERRCODE = '22004'; END IF;
  IF NOT moc_private.current_user_can(p_workspace_id, 'can_read') OR NOT (
    moc_private.current_user_can(p_workspace_id, 'can_create') OR moc_private.current_user_can(p_workspace_id, 'can_update')
  ) THEN
    RAISE EXCEPTION 'Insufficient workspace permission' USING ERRCODE = '42501';
  END IF;

  -- The parent row exists even before a user's first assignment. A definer
  -- lock preserves create-only access without requiring requests UPDATE RLS.
  PERFORM 1 FROM public.requests WHERE workspace_id = p_workspace_id AND id = p_request_id FOR UPDATE;
  IF NOT FOUND THEN RETURN false; END IF;

  IF NOT moc_private.current_user_can(p_workspace_id, 'can_read') OR NOT (
    moc_private.current_user_can(p_workspace_id, 'can_create') OR moc_private.current_user_can(p_workspace_id, 'can_update')
  ) THEN
    RAISE EXCEPTION 'Insufficient workspace permission' USING ERRCODE = '42501';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.workspace_users WHERE workspace_id = p_workspace_id AND user_id = p_user_id) THEN
    RETURN false;
  END IF;

  SELECT * INTO v_assignment FROM public.request_assignees
  WHERE request_id = p_request_id AND user_id = p_user_id
  ORDER BY (duty = p_duty) DESC, id LIMIT 1;

  IF NOT FOUND THEN
    IF NOT moc_private.current_user_can(p_workspace_id, 'can_create') THEN
      RAISE EXCEPTION 'Insufficient workspace permission' USING ERRCODE = '42501';
    END IF;
    INSERT INTO public.request_assignees (request_id, user_id, duty) VALUES (p_request_id, p_user_id, p_duty);
    RETURN true;
  END IF;

  IF v_assignment.duty = p_duty AND NOT EXISTS (
    SELECT 1 FROM public.request_assignees WHERE request_id = p_request_id AND user_id = p_user_id AND id <> v_assignment.id
  ) THEN RETURN false; END IF;
  IF NOT moc_private.current_user_can(p_workspace_id, 'can_update') THEN
    RAISE EXCEPTION 'Insufficient workspace permission' USING ERRCODE = '42501';
  END IF;

  -- Updating an assignment includes removing redundant representations of it;
  -- this does not require the actor to have general assignment delete authority.
  DELETE FROM public.request_assignees WHERE request_id = p_request_id AND user_id = p_user_id AND id <> v_assignment.id;
  GET DIAGNOSTICS v_removed = ROW_COUNT;
  IF v_assignment.duty <> p_duty THEN
    UPDATE public.request_assignees SET duty = p_duty WHERE id = v_assignment.id;
    RETURN true;
  END IF;
  RETURN v_removed > 0;
END;
$$;

CREATE OR REPLACE FUNCTION public.remove_request_assignee(p_workspace_id uuid, p_request_id uuid, p_user_id uuid)
RETURNS void
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF NOT moc_private.current_user_can(p_workspace_id, 'can_read') OR NOT moc_private.current_user_can(p_workspace_id, 'can_delete') THEN
    RAISE EXCEPTION 'Insufficient workspace permission' USING ERRCODE = '42501';
  END IF;
  PERFORM 1 FROM public.requests WHERE workspace_id = p_workspace_id AND id = p_request_id FOR UPDATE;
  IF NOT FOUND THEN RETURN; END IF;
  IF NOT moc_private.current_user_can(p_workspace_id, 'can_read') OR NOT moc_private.current_user_can(p_workspace_id, 'can_delete') THEN
    RAISE EXCEPTION 'Insufficient workspace permission' USING ERRCODE = '42501';
  END IF;
  DELETE FROM public.request_assignees WHERE request_id = p_request_id AND user_id = p_user_id;
END;
$$;

REVOKE ALL ON FUNCTION public.set_request_assignee(uuid, uuid, uuid, text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.remove_request_assignee(uuid, uuid, uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.set_request_assignee(uuid, uuid, uuid, text) TO moc_app;
GRANT EXECUTE ON FUNCTION public.remove_request_assignee(uuid, uuid, uuid) TO moc_app;

