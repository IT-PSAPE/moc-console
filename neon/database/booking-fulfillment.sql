ALTER TABLE public.booking_items ADD COLUMN IF NOT EXISTS substitution text;
ALTER TABLE public.bookings ADD COLUMN IF NOT EXISTS handover_shortages jsonb;

-- An approval is tied to the version the operator reviewed. The retained row
-- also makes a retry of the same approval safe after a lost response.
CREATE TABLE IF NOT EXISTS moc_private.booking_partial_handovers (
  booking_id uuid PRIMARY KEY REFERENCES public.bookings (id) ON DELETE CASCADE,
  expected_version timestamptz NOT NULL,
  actor_id uuid NOT NULL,
  shortages jsonb NOT NULL
);
REVOKE ALL ON TABLE moc_private.booking_partial_handovers FROM PUBLIC, moc_app, moc_public, moc_worker;

CREATE OR REPLACE FUNCTION moc_private.booking_shortages(
  p_booking_id uuid, p_labels text[], p_quantities jsonb, p_other text
) RETURNS jsonb
LANGUAGE sql STABLE SET search_path = pg_catalog
AS $$
  WITH requirements AS (
    SELECT label AS target, coalesce((p_quantities->>label)::integer, 1) AS requested, position
    FROM unnest(p_labels) WITH ORDINALITY AS labels(label, position)
    WHERE label ~ '[^[:space:]]'
    UNION ALL
    SELECT '', 1, cardinality(p_labels)::bigint + 1 WHERE p_other ~ '[^[:space:]]'
  ), allocations AS (
    SELECT matched.position
    FROM public.booking_items item JOIN public.equipment equipment ON equipment.id = item.equipment_id
    CROSS JOIN LATERAL (
      SELECT position FROM requirements
      WHERE CASE WHEN item.substitution IS NOT NULL THEN requirements.target = item.substitution
        ELSE requirements.target <> '' AND lower(btrim(requirements.target)) = lower(btrim(equipment.name)) END
      ORDER BY position LIMIT 1
    ) matched
    WHERE item.booking_id = p_booking_id AND equipment.status <> 'maintenance'
  ), counts AS (
    SELECT requirements.*, count(allocations.position) AS allocated
    FROM requirements LEFT JOIN allocations USING (position)
    GROUP BY requirements.position, requirements.target, requirements.requested
  )
  SELECT coalesce(jsonb_agg(jsonb_build_object('target', target, 'requested', requested, 'allocated', allocated)
    ORDER BY position) FILTER (WHERE allocated < requested), '[]'::jsonb) FROM counts
$$;
REVOKE ALL ON FUNCTION moc_private.booking_shortages(uuid,text[],jsonb,text) FROM PUBLIC, moc_app, moc_public, moc_worker;

CREATE OR REPLACE FUNCTION moc_private.protect_booking_handover() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog
AS $$
DECLARE
  v_shortages jsonb;
  v_unavailable boolean;
BEGIN
  -- This snapshot is derived only at checkout. Routine edits retain it.
  NEW.handover_shortages := OLD.handover_shortages;
  NEW.actual_checked_out_at := OLD.actual_checked_out_at;
  IF NEW.status = 'booked' THEN
    IF OLD.status <> 'booked' THEN
      DELETE FROM moc_private.booking_partial_handovers WHERE booking_id = NEW.id;
      NEW.handover_shortages := NULL;
    END IF;
    IF NEW.requested_equipment IS DISTINCT FROM OLD.requested_equipment
        OR NEW.other_equipment IS DISTINCT FROM OLD.other_equipment THEN
      UPDATE public.booking_items SET substitution = NULL WHERE booking_id = NEW.id AND
        ((substitution <> '' AND NOT substitution = ANY(NEW.requested_equipment)) OR
         (substitution = '' AND NEW.other_equipment IS DISTINCT FROM OLD.other_equipment));
    END IF;
    RETURN NEW;
  END IF;
  IF NEW.status <> 'checked_out' OR OLD.status = 'checked_out' THEN RETURN NEW; END IF;
  -- Reinstating an earlier checkout keeps the original handover record.
  IF OLD.actual_checked_out_at IS NOT NULL AND OLD.status <> 'booked' THEN RETURN NEW; END IF;

  -- Allocation and approval both lock the booking first. Lock its inventory in
  -- a consistent order so concurrent maintenance and renames cannot change the review.
  PERFORM equipment.id FROM public.booking_items item
    JOIN public.equipment equipment ON equipment.id = item.equipment_id
    WHERE item.booking_id = NEW.id ORDER BY equipment.id FOR UPDATE OF equipment;
  IF NOT FOUND THEN RAISE EXCEPTION 'Allocate equipment before checkout.' USING ERRCODE = 'MB002'; END IF;
  SELECT EXISTS (SELECT 1 FROM public.booking_items item JOIN public.equipment equipment ON equipment.id = item.equipment_id
    WHERE item.booking_id = NEW.id AND equipment.status = 'maintenance') INTO v_unavailable;
  IF v_unavailable THEN
    RAISE EXCEPTION 'Remove equipment under maintenance before checkout.' USING ERRCODE = 'MB002';
  END IF;

  v_shortages := moc_private.booking_shortages(NEW.id, NEW.requested_equipment, NEW.requested_equipment_quantities, NEW.other_equipment);
  IF v_shortages <> '[]'::jsonb AND NOT EXISTS (
    SELECT 1 FROM moc_private.booking_partial_handovers WHERE booking_id = NEW.id AND
      expected_version = OLD.updated_at AND shortages = v_shortages AND actor_id = moc_private.actor_id()
  ) THEN RAISE EXCEPTION 'Review missing equipment and confirm the partial checkout in Console.' USING ERRCODE = 'MB001'; END IF;
  NEW.handover_shortages := v_shortages;
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION moc_private.protect_booking_handover() FROM PUBLIC, moc_app, moc_public, moc_worker;
DROP TRIGGER IF EXISTS protect_booking_handover ON public.bookings;
CREATE TRIGGER protect_booking_handover BEFORE UPDATE ON public.bookings
  FOR EACH ROW EXECUTE FUNCTION moc_private.protect_booking_handover();

CREATE OR REPLACE FUNCTION moc_private.record_booking_checkout()
RETURNS trigger LANGUAGE plpgsql SET search_path = pg_catalog
AS $$
BEGIN
  IF NEW.status = 'checked_out' THEN
    NEW.actual_checked_out_at := coalesce(OLD.actual_checked_out_at, clock_timestamp());
  ELSIF NEW.status = 'booked' THEN
    NEW.actual_checked_out_at := NULL;
  END IF;
  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.approve_partial_booking_checkout(
  p_workspace_id uuid, p_booking_id uuid, p_expected_version timestamptz, p_shortages jsonb
) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog
AS $$
DECLARE
  v_booking public.bookings;
  v_actor_id uuid := moc_private.actor_id();
BEGIN
  IF NOT coalesce(moc_private.is_workspace_member(p_workspace_id)
      AND moc_private.current_user_can(p_workspace_id, 'can_update'), false) THEN
    RAISE EXCEPTION 'Insufficient permission' USING ERRCODE = '42501';
  END IF;
  SELECT * INTO v_booking FROM public.bookings WHERE id = p_booking_id AND workspace_id = p_workspace_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Booking not found' USING ERRCODE = 'P0002'; END IF;
  IF v_booking.status = 'checked_out' AND EXISTS (SELECT 1 FROM moc_private.booking_partial_handovers
    WHERE booking_id = p_booking_id AND expected_version = p_expected_version AND actor_id = v_actor_id AND shortages = p_shortages)
    THEN RETURN; END IF;
  IF v_booking.status <> 'booked' OR v_booking.updated_at IS DISTINCT FROM p_expected_version THEN
    RAISE EXCEPTION 'This booking changed elsewhere. Review the latest details before trying again.' USING ERRCODE = 'MB003';
  END IF;
  IF jsonb_typeof(p_shortages) IS DISTINCT FROM 'array' OR p_shortages = '[]'::jsonb THEN
    RAISE EXCEPTION 'Review the outstanding equipment for the handover.' USING ERRCODE = 'MB001';
  END IF;
  INSERT INTO moc_private.booking_partial_handovers (booking_id, expected_version, actor_id, shortages)
    VALUES (p_booking_id, p_expected_version, v_actor_id, p_shortages);
  UPDATE public.bookings SET status = 'checked_out' WHERE id = p_booking_id;
  IF NOT EXISTS (SELECT 1 FROM public.bookings WHERE id = p_booking_id AND handover_shortages = p_shortages) THEN
    RAISE EXCEPTION 'The equipment changed. Review the latest details before trying again.' USING ERRCODE = 'MB003';
  END IF;
END;
$$;
REVOKE ALL ON FUNCTION public.approve_partial_booking_checkout(uuid,uuid,timestamptz,jsonb) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.approve_partial_booking_checkout(uuid,uuid,timestamptz,jsonb) TO moc_app;

CREATE OR REPLACE FUNCTION public.set_booking_substitution(
  p_workspace_id uuid, p_booking_id uuid, p_item_id uuid, p_target text, p_expected_version timestamptz
) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog
AS $$
DECLARE
  v_booking public.bookings;
  v_substitution text;
BEGIN
  IF NOT coalesce(moc_private.is_workspace_member(p_workspace_id)
      AND moc_private.current_user_can(p_workspace_id, 'can_update'), false) THEN
    RAISE EXCEPTION 'Insufficient permission' USING ERRCODE = '42501';
  END IF;
  SELECT * INTO v_booking FROM public.bookings WHERE id = p_booking_id AND workspace_id = p_workspace_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Booking not found' USING ERRCODE = 'P0002'; END IF;
  SELECT substitution INTO v_substitution FROM public.booking_items WHERE id = p_item_id AND booking_id = p_booking_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'Booking item not found' USING ERRCODE = 'P0002'; END IF;
  IF v_booking.status <> 'booked' THEN RAISE EXCEPTION 'The booking is no longer awaiting checkout.' USING ERRCODE = 'MB003'; END IF;
  IF v_substitution IS NOT DISTINCT FROM p_target THEN RETURN; END IF;
  IF v_booking.updated_at IS DISTINCT FROM p_expected_version THEN
    RAISE EXCEPTION 'This booking changed elsewhere. Review the latest details before trying again.' USING ERRCODE = 'MB003';
  END IF;
  IF p_target IS NOT NULL AND NOT coalesce(CASE WHEN p_target = '' THEN v_booking.other_equipment ~ '[^[:space:]]'
      ELSE p_target = ANY(v_booking.requested_equipment) END, false) THEN
    RAISE EXCEPTION 'Choose an item from the equipment request.' USING ERRCODE = '23514';
  END IF;
  UPDATE public.booking_items SET substitution = p_target WHERE id = p_item_id;
  UPDATE public.bookings SET equipment_revision = equipment_revision + 1 WHERE id = p_booking_id;
END;
$$;
REVOKE ALL ON FUNCTION public.set_booking_substitution(uuid,uuid,uuid,text,timestamptz) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.set_booking_substitution(uuid,uuid,uuid,text,timestamptz) TO moc_app;
