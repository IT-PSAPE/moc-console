-- Request type administration uses the workspace role manager permission.
ALTER POLICY request_categories_insert ON public.request_categories
  WITH CHECK (moc_private.is_workspace_member(workspace_id) AND moc_private.current_user_can(workspace_id, 'can_manage_roles'));

ALTER POLICY request_categories_update ON public.request_categories
  USING (moc_private.is_workspace_member(workspace_id) AND moc_private.current_user_can(workspace_id, 'can_manage_roles'))
  WITH CHECK (moc_private.is_workspace_member(workspace_id) AND moc_private.current_user_can(workspace_id, 'can_manage_roles'));

ALTER POLICY request_categories_delete ON public.request_categories
  USING (moc_private.is_workspace_member(workspace_id) AND moc_private.current_user_can(workspace_id, 'can_manage_roles'));
