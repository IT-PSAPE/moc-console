-- Run after storage.sql and daily-quote-images.sql.
CREATE OR REPLACE FUNCTION moc_private.storage_upload_write_allowed(p_owner uuid, p_workspace uuid, p_purpose text)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_role_id uuid;
  v_allowed boolean;
BEGIN
  IF p_owner IS NULL OR (current_setting('role') <> 'moc_worker' AND p_owner IS DISTINCT FROM moc_private.actor_id()) THEN
    RETURN false;
  END IF;
  IF p_workspace IS NULL THEN
    RETURN p_purpose = 'avatar';
  END IF;

  -- Order the upload write and a concurrent change to the actor's permissions.
  SELECT membership.role_id INTO v_role_id FROM public.workspace_users membership
   WHERE membership.workspace_id = p_workspace AND membership.user_id = p_owner FOR SHARE;
  IF NOT FOUND THEN
    RETURN false;
  END IF;
  SELECT CASE p_purpose
           WHEN 'quote-image' THEN role.can_manage_roles
           WHEN 'avatar' THEN role.can_create
           WHEN 'stream-thumbnail' THEN role.can_create
           WHEN 'broadcast-audio' THEN role.can_create
           WHEN 'broadcast-video' THEN role.can_create
           ELSE false
         END INTO v_allowed
    FROM public.roles role WHERE role.id = v_role_id FOR SHARE;
  RETURN coalesce(v_allowed, false);
END;
$$;

REVOKE ALL ON FUNCTION moc_private.storage_upload_write_allowed(uuid, uuid, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION moc_private.storage_upload_write_allowed(uuid, uuid, text) TO moc_app, moc_worker;

DROP POLICY IF EXISTS storage_uploads_app_owner ON moc_private.storage_uploads;
CREATE POLICY storage_uploads_app_owner ON moc_private.storage_uploads
  FOR ALL TO moc_app
  USING (owner_user_id = moc_private.actor_id())
  WITH CHECK (
    owner_user_id = moc_private.actor_id()
    AND workspace_id IS NOT DISTINCT FROM nullif(current_setting('moc.workspace_id', true), '')::uuid
    AND moc_private.storage_upload_write_allowed(owner_user_id, workspace_id, purpose)
  );

DROP POLICY IF EXISTS storage_chunks_app_owner ON moc_private.storage_upload_chunks;
CREATE POLICY storage_chunks_app_owner ON moc_private.storage_upload_chunks
  FOR ALL TO moc_app
  USING (EXISTS (
    SELECT 1 FROM moc_private.storage_uploads upload
    WHERE upload.id = upload_id AND upload.owner_user_id = moc_private.actor_id()
  ))
  WITH CHECK (EXISTS (
    SELECT 1 FROM moc_private.storage_uploads upload
    WHERE upload.id = upload_id AND upload.owner_user_id = moc_private.actor_id() AND upload.status = 'uploading'
      AND upload.workspace_id IS NOT DISTINCT FROM nullif(current_setting('moc.workspace_id', true), '')::uuid
      AND moc_private.storage_upload_write_allowed(upload.owner_user_id, upload.workspace_id, upload.purpose)
  ));

CREATE OR REPLACE FUNCTION moc_private.enqueue_storage_upload(p_upload_id uuid)
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_upload moc_private.storage_uploads%ROWTYPE;
  v_chunk_count integer;
  v_actor_id uuid := moc_private.actor_id();
BEGIN
  SELECT upload.* INTO v_upload
    FROM moc_private.storage_uploads upload
   WHERE upload.id = p_upload_id AND upload.owner_user_id = v_actor_id
     AND upload.workspace_id IS NOT DISTINCT FROM nullif(current_setting('moc.workspace_id', true), '')::uuid
   FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Storage upload not found' USING ERRCODE = 'P0002';
  END IF;
  IF v_upload.status IN ('queued', 'processing', 'complete') THEN
    RETURN v_upload.status;
  END IF;
  IF v_upload.status <> 'uploading' THEN
    RAISE EXCEPTION 'Storage upload cannot be finalized' USING ERRCODE = '55000';
  END IF;
  IF NOT moc_private.storage_upload_write_allowed(v_actor_id, v_upload.workspace_id, v_upload.purpose) THEN
    RAISE EXCEPTION 'Workspace permission required' USING ERRCODE = '42501';
  END IF;

  SELECT count(*) INTO v_chunk_count
    FROM moc_private.storage_upload_chunks chunk WHERE chunk.upload_id = p_upload_id;
  IF v_chunk_count <> v_upload.expected_chunks THEN
    RAISE EXCEPTION 'Storage upload is missing chunks' USING ERRCODE = '23514';
  END IF;

  UPDATE moc_private.storage_uploads SET status = 'queued', updated_at = now() WHERE id = p_upload_id;
  INSERT INTO moc_private.storage_finalize_jobs(upload_id) VALUES (p_upload_id);
  RETURN 'queued';
END;
$$;
