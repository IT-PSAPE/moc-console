ALTER TABLE public.streams ADD COLUMN IF NOT EXISTS pending_metadata jsonb;
