-- Apply after broadcast-captions.sql.
-- Check final order at the end of each statement so retained rows can swap positions.
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid='public.broadcast_items'::regclass
    AND conname='broadcast_items_broadcast_id_sort_order_key' AND condeferrable AND NOT condeferred) THEN
    ALTER TABLE public.broadcast_items
      DROP CONSTRAINT broadcast_items_broadcast_id_sort_order_key,
      ADD CONSTRAINT broadcast_items_broadcast_id_sort_order_key
        UNIQUE (broadcast_id, sort_order) DEFERRABLE INITIALLY IMMEDIATE;
  END IF;
END $$;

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
    AND ((TG_OP='DELETE' AND ((object.bucket=OLD.storage_bucket AND object.object_path=OLD.storage_path)
      OR object.object_path=OLD.captions_path) AND object.purpose IN ('broadcast-audio','broadcast-video','broadcast-captions'))
      OR (TG_OP='UPDATE' AND object.object_path=OLD.captions_path AND object.purpose='broadcast-captions'))
  ON CONFLICT (bucket,object_path) DO UPDATE
    SET next_attempt_at=least(moc_private.broadcast_media_cleanup.next_attempt_at,now());
  RETURN CASE WHEN TG_OP='DELETE' THEN OLD ELSE NEW END;
END;
$$;
REVOKE ALL ON FUNCTION moc_private.queue_removed_broadcast_media() FROM PUBLIC,moc_app,moc_public,moc_worker;

DROP TRIGGER IF EXISTS broadcast_item_queue_caption_cleanup ON public.broadcast_items;
CREATE TRIGGER broadcast_item_queue_caption_cleanup AFTER UPDATE OF captions_path ON public.broadcast_items
  FOR EACH ROW WHEN (OLD.captions_path IS NOT NULL AND OLD.captions_path IS DISTINCT FROM NEW.captions_path)
  EXECUTE FUNCTION moc_private.queue_removed_broadcast_media();
