-- Apply transactionally after storage.sql and entity-creation-receipts.sql.
CREATE OR REPLACE FUNCTION public.touch_broadcast_version() RETURNS trigger
LANGUAGE plpgsql SET search_path TO 'pg_catalog','public' AS $$
BEGIN
  NEW.updated_at := greatest(clock_timestamp(), OLD.updated_at + interval '1 microsecond');
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.touch_broadcast_version() FROM PUBLIC;
DROP TRIGGER IF EXISTS set_broadcasts_updated_at ON public.broadcasts;
CREATE TRIGGER set_broadcasts_updated_at BEFORE UPDATE ON public.broadcasts
  FOR EACH ROW EXECUTE FUNCTION public.touch_broadcast_version();

CREATE TABLE IF NOT EXISTS moc_private.broadcast_media_cleanup (
  bucket text NOT NULL CHECK (bucket='broadcast-media'),
  object_path text NOT NULL,
  workspace_id uuid NOT NULL,
  owner_user_id uuid NOT NULL,
  purpose text NOT NULL CHECK (purpose IN ('broadcast-audio','broadcast-video')),
  attempt integer NOT NULL DEFAULT 0,
  next_attempt_at timestamptz NOT NULL DEFAULT now(),
  lease_token uuid,
  lease_until timestamptz,
  last_error text,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (bucket,object_path)
);
REVOKE ALL ON moc_private.broadcast_media_cleanup FROM PUBLIC,moc_app,moc_public,moc_worker;
GRANT SELECT,INSERT,UPDATE,DELETE ON moc_private.broadcast_media_cleanup TO moc_worker;
ALTER TABLE moc_private.broadcast_media_cleanup ENABLE ROW LEVEL SECURITY;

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
  WHERE object.bucket='broadcast-media' AND object.bucket=OLD.storage_bucket
    AND object.object_path=OLD.storage_path AND object.workspace_id=v_workspace
    AND object.purpose IN ('broadcast-audio','broadcast-video')
  ON CONFLICT (bucket,object_path) DO UPDATE
    SET next_attempt_at=least(moc_private.broadcast_media_cleanup.next_attempt_at,now());
  RETURN OLD;
END;
$$;
REVOKE ALL ON FUNCTION moc_private.queue_removed_broadcast_media() FROM PUBLIC,moc_app,moc_public,moc_worker;
DROP TRIGGER IF EXISTS broadcast_item_queue_cleanup ON public.broadcast_items;
CREATE TRIGGER broadcast_item_queue_cleanup BEFORE DELETE ON public.broadcast_items
  FOR EACH ROW EXECUTE FUNCTION moc_private.queue_removed_broadcast_media();

-- Capture the workspace before a parent/workspace cascade removes the broadcast row.
CREATE OR REPLACE FUNCTION moc_private.queue_deleted_broadcast_media() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $$
BEGIN
  INSERT INTO moc_private.broadcast_media_cleanup (bucket,object_path,workspace_id,owner_user_id,purpose)
  SELECT DISTINCT object.bucket,object.object_path,object.workspace_id,object.owner_user_id,object.purpose
  FROM public.broadcast_items item JOIN moc_private.storage_objects object
    ON object.bucket=item.storage_bucket AND object.object_path=item.storage_path
  WHERE item.broadcast_id=OLD.id AND object.bucket='broadcast-media'
    AND object.workspace_id=OLD.workspace_id AND object.purpose IN ('broadcast-audio','broadcast-video')
  ON CONFLICT (bucket,object_path) DO UPDATE
    SET next_attempt_at=least(moc_private.broadcast_media_cleanup.next_attempt_at,now());
  RETURN OLD;
END;
$$;
REVOKE ALL ON FUNCTION moc_private.queue_deleted_broadcast_media() FROM PUBLIC,moc_app,moc_public,moc_worker;
DROP TRIGGER IF EXISTS broadcast_queue_cleanup ON public.broadcasts;
CREATE TRIGGER broadcast_queue_cleanup BEFORE DELETE ON public.broadcasts
  FOR EACH ROW EXECUTE FUNCTION moc_private.queue_deleted_broadcast_media();

CREATE OR REPLACE FUNCTION moc_private.queue_unattached_broadcast_media() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $$
BEGIN
  IF NEW.bucket='broadcast-media' AND NEW.workspace_id IS NOT NULL AND NEW.upload_id IS NOT NULL
     AND NEW.purpose IN ('broadcast-audio','broadcast-video') THEN
    INSERT INTO moc_private.broadcast_media_cleanup (bucket,object_path,workspace_id,owner_user_id,purpose,next_attempt_at)
    SELECT NEW.bucket,NEW.object_path,NEW.workspace_id,NEW.owner_user_id,NEW.purpose,upload.expires_at
    FROM moc_private.storage_uploads upload WHERE upload.id=NEW.upload_id
    ON CONFLICT (bucket,object_path) DO NOTHING;
  END IF;
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION moc_private.queue_unattached_broadcast_media() FROM PUBLIC,moc_app,moc_public,moc_worker;
DROP TRIGGER IF EXISTS broadcast_object_queue_cleanup ON moc_private.storage_objects;
CREATE TRIGGER broadcast_object_queue_cleanup AFTER INSERT ON moc_private.storage_objects
  FOR EACH ROW EXECUTE FUNCTION moc_private.queue_unattached_broadcast_media();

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
      AND purpose IN ('broadcast-audio','broadcast-video')
    ORDER BY object_path COLLATE "C" FOR UPDATE
  ) locked;
  IF v_count<>cardinality(p_paths) THEN
    RAISE EXCEPTION 'Storage object not found' USING ERRCODE='P0002';
  END IF;
  IF EXISTS (SELECT 1 FROM public.broadcast_items WHERE storage_bucket='broadcast-media' AND storage_path=ANY(p_paths)) THEN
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
