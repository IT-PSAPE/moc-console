-- Apply after broadcast-integrity.sql and storage-upload-permissions.sql.
ALTER TABLE public.broadcast_items ADD COLUMN IF NOT EXISTS captions_path text;
ALTER TABLE public.broadcast_items DROP CONSTRAINT IF EXISTS broadcast_items_captions_path_check;
ALTER TABLE public.broadcast_items ADD CONSTRAINT broadcast_items_captions_path_check
  CHECK (captions_path IS NULL OR mime_type LIKE 'video/%');
CREATE INDEX IF NOT EXISTS broadcast_items_captions_path_idx
  ON public.broadcast_items(captions_path) WHERE captions_path IS NOT NULL;

ALTER TABLE moc_private.storage_uploads DROP CONSTRAINT IF EXISTS storage_uploads_purpose_check;
ALTER TABLE moc_private.storage_uploads ADD CONSTRAINT storage_uploads_purpose_check
  CHECK (purpose IN ('avatar','stream-thumbnail','quote-image','broadcast-audio','broadcast-video','broadcast-captions'));

ALTER TABLE moc_private.broadcast_media_cleanup DROP CONSTRAINT IF EXISTS broadcast_media_cleanup_purpose_check;
ALTER TABLE moc_private.broadcast_media_cleanup ADD CONSTRAINT broadcast_media_cleanup_purpose_check
  CHECK (purpose IN ('broadcast-audio','broadcast-video','broadcast-captions'));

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
           WHEN 'broadcast-captions' THEN role.can_create OR role.can_update
           ELSE false
         END INTO v_allowed
    FROM public.roles role WHERE role.id = v_role_id FOR SHARE;
  RETURN coalesce(v_allowed, false);
END;
$$;

REVOKE ALL ON FUNCTION moc_private.storage_upload_write_allowed(uuid, uuid, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION moc_private.storage_upload_write_allowed(uuid, uuid, text) TO moc_app, moc_worker;

CREATE OR REPLACE FUNCTION moc_private.queue_removed_broadcast_media() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $$
DECLARE v_workspace uuid;
BEGIN
  v_workspace := coalesce(
    (SELECT workspace_id FROM public.broadcasts WHERE id=OLD.broadcast_id),
    nullif(current_setting('moc.workspace_id',true),'')::uuid
  );
  INSERT INTO moc_private.broadcast_media_cleanup (bucket,object_path,workspace_id,owner_user_id,purpose)
  SELECT object.bucket,object.object_path,object.workspace_id,object.owner_user_id,object.purpose
  FROM moc_private.storage_objects object
  WHERE object.bucket='broadcast-media' AND object.workspace_id=v_workspace
    AND ((object.bucket=OLD.storage_bucket AND object.object_path=OLD.storage_path)
      OR object.object_path=OLD.captions_path)
    AND object.purpose IN ('broadcast-audio','broadcast-video','broadcast-captions')
  ON CONFLICT (bucket,object_path) DO UPDATE
    SET next_attempt_at=least(moc_private.broadcast_media_cleanup.next_attempt_at,now());
  RETURN OLD;
END;
$$;
REVOKE ALL ON FUNCTION moc_private.queue_removed_broadcast_media() FROM PUBLIC,moc_app,moc_public,moc_worker;

-- Capture the workspace before a parent/workspace cascade removes the broadcast row.
CREATE OR REPLACE FUNCTION moc_private.queue_deleted_broadcast_media() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $$
BEGIN
  INSERT INTO moc_private.broadcast_media_cleanup (bucket,object_path,workspace_id,owner_user_id,purpose)
  SELECT DISTINCT object.bucket,object.object_path,object.workspace_id,object.owner_user_id,object.purpose
  FROM public.broadcast_items item JOIN moc_private.storage_objects object
    ON ((object.bucket=item.storage_bucket AND object.object_path=item.storage_path)
      OR object.object_path=item.captions_path)
  WHERE item.broadcast_id=OLD.id AND object.bucket='broadcast-media'
    AND object.workspace_id=OLD.workspace_id AND object.purpose IN ('broadcast-audio','broadcast-video','broadcast-captions')
  ON CONFLICT (bucket,object_path) DO UPDATE
    SET next_attempt_at=least(moc_private.broadcast_media_cleanup.next_attempt_at,now());
  RETURN OLD;
END;
$$;
REVOKE ALL ON FUNCTION moc_private.queue_deleted_broadcast_media() FROM PUBLIC,moc_app,moc_public,moc_worker;

CREATE OR REPLACE FUNCTION moc_private.queue_unattached_broadcast_media() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $$
BEGIN
  IF NEW.bucket='broadcast-media' AND NEW.workspace_id IS NOT NULL AND NEW.upload_id IS NOT NULL
     AND NEW.purpose IN ('broadcast-audio','broadcast-video','broadcast-captions') THEN
    INSERT INTO moc_private.broadcast_media_cleanup (bucket,object_path,workspace_id,owner_user_id,purpose,next_attempt_at)
    SELECT NEW.bucket,NEW.object_path,NEW.workspace_id,NEW.owner_user_id,NEW.purpose,upload.expires_at
    FROM moc_private.storage_uploads upload WHERE upload.id=NEW.upload_id
    ON CONFLICT (bucket,object_path) DO NOTHING;
  END IF;
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION moc_private.queue_unattached_broadcast_media() FROM PUBLIC,moc_app,moc_public,moc_worker;

CREATE OR REPLACE FUNCTION moc_private.queue_owned_broadcast_media_cleanup(p_workspace uuid,p_paths text[]) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $$
DECLARE v_count integer;
BEGIN
  IF p_workspace IS DISTINCT FROM nullif(current_setting('moc.workspace_id',true),'')::uuid
     OR NOT moc_private.current_user_can(p_workspace,'can_delete') THEN
    RAISE EXCEPTION 'Workspace permission required' USING ERRCODE='42501';
  END IF;
  SELECT count(*) INTO v_count FROM (
    SELECT object_path FROM moc_private.storage_objects
    WHERE bucket='broadcast-media' AND object_path=ANY(p_paths)
      AND owner_user_id=moc_private.actor_id() AND workspace_id=p_workspace
      AND purpose IN ('broadcast-audio','broadcast-video','broadcast-captions')
    ORDER BY object_path COLLATE "C" FOR UPDATE
  ) locked;
  IF v_count<>cardinality(p_paths) THEN
    RAISE EXCEPTION 'Storage object not found' USING ERRCODE='P0002';
  END IF;
  IF EXISTS (SELECT 1 FROM public.broadcast_items WHERE (storage_bucket='broadcast-media' AND storage_path=ANY(p_paths)) OR captions_path=ANY(p_paths)) THEN
    RAISE EXCEPTION 'This media is still attached to a broadcast' USING ERRCODE='23514';
  END IF;
  INSERT INTO moc_private.broadcast_media_cleanup (bucket,object_path,workspace_id,owner_user_id,purpose)
  SELECT bucket,object_path,workspace_id,owner_user_id,purpose FROM moc_private.storage_objects
  WHERE bucket='broadcast-media' AND object_path=ANY(p_paths)
  ON CONFLICT (bucket,object_path) DO UPDATE SET next_attempt_at=now();
END;
$$;
REVOKE ALL ON FUNCTION moc_private.queue_owned_broadcast_media_cleanup(uuid,text[]) FROM PUBLIC,moc_app,moc_public,moc_worker;
GRANT EXECUTE ON FUNCTION moc_private.queue_owned_broadcast_media_cleanup(uuid,text[]) TO moc_app;
