-- Clients compare updated_at as a row version. A transaction that started
-- earlier can commit a valid update after reading a newer committed version.
CREATE OR REPLACE FUNCTION public.set_updated_at() RETURNS trigger
LANGUAGE plpgsql
SET search_path TO 'pg_catalog', 'public'
AS $$
BEGIN
  IF TG_TABLE_NAME IN ('requests', 'bookings')
    AND (to_jsonb(NEW) - 'updated_at') = (to_jsonb(OLD) - 'updated_at')
  THEN
    NEW.updated_at := OLD.updated_at;
  ELSE
    NEW.updated_at := greatest(clock_timestamp(), OLD.updated_at + interval '1 microsecond');
  END IF;
  RETURN NEW;
END;
$$;
