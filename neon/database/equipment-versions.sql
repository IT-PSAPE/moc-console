ALTER TABLE public.equipment ADD COLUMN IF NOT EXISTS updated_at timestamptz NOT NULL DEFAULT now();

CREATE OR REPLACE FUNCTION public.touch_equipment_version() RETURNS trigger
LANGUAGE plpgsql SET search_path TO 'pg_catalog', 'public'
AS $$
BEGIN
  IF (to_jsonb(NEW) - 'updated_at') IS NOT DISTINCT FROM (to_jsonb(OLD) - 'updated_at') THEN
    NEW.updated_at := OLD.updated_at;
  ELSE
    NEW.updated_at := greatest(clock_timestamp(), OLD.updated_at + interval '1 microsecond');
  END IF;
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.touch_equipment_version() FROM PUBLIC;

DROP TRIGGER IF EXISTS equipment_touch_version ON public.equipment;
CREATE TRIGGER equipment_touch_version BEFORE UPDATE ON public.equipment
FOR EACH ROW EXECUTE FUNCTION public.touch_equipment_version();
