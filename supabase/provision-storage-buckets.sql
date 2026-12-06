-- Run only on the selected MoC Supabase project after the platform bootstrap.
-- This registers missing private buckets and never changes existing buckets or
-- writes storage.objects. Use the Storage API/S3 for object operations.
DO $buckets$
DECLARE
  bucket_id text;
BEGIN
  IF to_regclass('storage.buckets') IS NULL THEN
    RAISE EXCEPTION 'Supabase Storage is not installed on this database';
  END IF;
  IF to_regclass('moc_migrations.applied') IS NULL THEN
    RAISE EXCEPTION 'Expected a migrated MoC database';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM moc_migrations.applied WHERE version = '202612060001') THEN
    RAISE EXCEPTION 'Expected MoC platform migration 202612060001';
  END IF;

  INSERT INTO storage.buckets (id, name, public)
  VALUES ('avatars','avatars',false), ('media','media',false), ('broadcast-media','broadcast-media',false)
  ON CONFLICT (id) DO NOTHING;

  -- Locks last until commit, so conflicting updates cannot pass verification.
  FOREACH bucket_id IN ARRAY ARRAY['avatars','media','broadcast-media']
  LOOP
    PERFORM 1 FROM storage.buckets b
      WHERE b.id = bucket_id AND b.name = bucket_id AND b.public IS FALSE
      FOR SHARE;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'Bucket % already exists with conflicting name or visibility; no changes applied', bucket_id;
    END IF;
  END LOOP;
END;
$buckets$;

SELECT id, name, public, file_size_limit, allowed_mime_types
FROM storage.buckets
WHERE id IN ('avatars','media','broadcast-media')
ORDER BY id;
