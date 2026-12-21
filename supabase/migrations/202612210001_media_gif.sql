-- Festival themes can use GIFs: let the media store accept them (Admin also adds this by itself the
-- first time a GIF is uploaded, so running this file by hand is optional).
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_namespace WHERE nspname = 'storage')
     AND EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'storage' AND table_name = 'buckets') THEN
    UPDATE storage.buckets
       SET allowed_mime_types = array_append(allowed_mime_types, 'image/gif')
     WHERE id = 'media' AND allowed_mime_types IS NOT NULL AND NOT ('image/gif' = ANY (allowed_mime_types));
  END IF;
END $$;
