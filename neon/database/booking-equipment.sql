-- Install after item-discussion.sql so allocation changes retain equipment activity.
ALTER TABLE public.bookings ADD COLUMN IF NOT EXISTS equipment_revision bigint NOT NULL DEFAULT 0;

CREATE OR REPLACE FUNCTION public.set_booking_equipment(
  p_workspace_id uuid, p_booking_id uuid, p_equipment_ids uuid[], p_expected_equipment_ids uuid[]
) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog
AS $$
DECLARE
  v_status public.booking_status;
  v_existing uuid[];
  v_selected uuid[];
  v_expected uuid[];
BEGIN
  IF NOT coalesce(moc_private.is_workspace_member(p_workspace_id)
      AND moc_private.current_user_can(p_workspace_id, 'can_update'), false) THEN
    RAISE EXCEPTION 'Insufficient permission' USING ERRCODE = '42501';
  END IF;

  SELECT status INTO v_status FROM public.bookings
    WHERE id = p_booking_id AND workspace_id = p_workspace_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Booking not found' USING ERRCODE = 'P0002'; END IF;
  IF p_equipment_ids IS NULL OR p_expected_equipment_ids IS NULL
      OR cardinality(p_equipment_ids) > 100 OR cardinality(p_expected_equipment_ids) > 100
      OR array_position(p_equipment_ids, NULL) IS NOT NULL
      OR array_position(p_expected_equipment_ids, NULL) IS NOT NULL THEN
    RAISE EXCEPTION 'Choose valid equipment.' USING ERRCODE = '23514';
  END IF;
  SELECT coalesce(array_agg(DISTINCT id ORDER BY id), ARRAY[]::uuid[]) INTO v_selected FROM unnest(p_equipment_ids) AS ids(id);
  SELECT coalesce(array_agg(DISTINCT id ORDER BY id), ARRAY[]::uuid[]) INTO v_expected FROM unnest(p_expected_equipment_ids) AS ids(id);
  SELECT coalesce(array_agg(equipment_id ORDER BY equipment_id), ARRAY[]::uuid[]) INTO v_existing
    FROM public.booking_items WHERE booking_id = p_booking_id;
  IF v_existing = v_selected THEN RETURN; END IF;
  IF v_status <> 'booked' THEN
    RAISE EXCEPTION 'Allocate equipment before checkout. Existing allocation history is retained.';
  END IF;
  IF v_existing <> v_expected THEN
    RAISE EXCEPTION 'The allocation changed. Reload the booking before trying again.' USING ERRCODE = '23505';
  END IF;

  -- Serialize competing allocations before testing the gear's availability.
  PERFORM id FROM public.equipment WHERE workspace_id = p_workspace_id
    AND id = ANY(v_existing || v_selected) ORDER BY id FOR UPDATE;
  IF (SELECT count(*) FROM public.equipment WHERE workspace_id = p_workspace_id AND id = ANY(v_selected)) <> cardinality(v_selected) THEN
    RAISE EXCEPTION 'Equipment must belong to the booking workspace.' USING ERRCODE = '23514';
  END IF;
  PERFORM moc_private.assert_booking_equipment_available(p_booking_id,
    ARRAY(SELECT id FROM unnest(v_selected) AS ids(id) WHERE NOT id = ANY(v_existing)));

  DELETE FROM public.booking_items WHERE booking_id = p_booking_id AND NOT equipment_id = ANY(v_selected);
  INSERT INTO public.booking_items (booking_id, equipment_id)
    SELECT p_booking_id, id FROM unnest(v_selected) AS ids(id) WHERE NOT id = ANY(v_existing);
  UPDATE public.bookings SET equipment_revision = equipment_revision + 1
    WHERE id = p_booking_id AND workspace_id = p_workspace_id;
END;
$$;
REVOKE ALL ON FUNCTION public.set_booking_equipment(uuid,uuid,uuid[],uuid[]) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.set_booking_equipment(uuid,uuid,uuid[],uuid[]) TO moc_app;

CREATE OR REPLACE FUNCTION moc_private.assert_booking_equipment_available(p_booking_id uuid, p_equipment_ids uuid[])
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog
AS $$
BEGIN
  PERFORM id FROM public.equipment WHERE id = ANY(p_equipment_ids) ORDER BY id FOR UPDATE;
  IF EXISTS (
    SELECT 1 FROM public.equipment equipment WHERE equipment.id = ANY(p_equipment_ids)
      AND (equipment.status <> 'available' OR EXISTS (
        SELECT 1 FROM public.booking_items item JOIN public.bookings booking ON booking.id = item.booking_id
        WHERE item.equipment_id = equipment.id AND booking.id <> p_booking_id
          AND booking.status IN ('booked', 'checked_out')
      ))
  ) THEN RAISE EXCEPTION 'One or more selected items are unavailable. Reload the equipment list.' USING ERRCODE = '23505'; END IF;
END;
$$;
REVOKE ALL ON FUNCTION moc_private.assert_booking_equipment_available(uuid,uuid[]) FROM PUBLIC, moc_app, moc_public, moc_worker;

CREATE OR REPLACE FUNCTION moc_private.guard_booking_equipment_status()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog
AS $$
BEGIN
  IF (TG_OP = 'INSERT' OR NEW.checked_out_at IS DISTINCT FROM OLD.checked_out_at
      OR NEW.expected_return_at IS DISTINCT FROM OLD.expected_return_at)
      AND NEW.expected_return_at <= NEW.checked_out_at THEN
    RAISE EXCEPTION 'Expected return must be after checkout.';
  END IF;
  IF TG_OP = 'INSERT' THEN RETURN NEW; END IF;
  IF NEW.status NOT IN ('booked', 'checked_out') OR OLD.status IN ('booked', 'checked_out') THEN RETURN NEW; END IF;
  PERFORM moc_private.assert_booking_equipment_available(NEW.id,
    ARRAY(SELECT equipment_id FROM public.booking_items WHERE booking_id = NEW.id ORDER BY equipment_id));
  NEW.returned_at := NULL;
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION moc_private.guard_booking_equipment_status() FROM PUBLIC, moc_app, moc_public, moc_worker;
DROP TRIGGER IF EXISTS guard_booking_equipment_status ON public.bookings;
CREATE TRIGGER guard_booking_equipment_status BEFORE INSERT OR UPDATE OF status, checked_out_at, expected_return_at
  ON public.bookings FOR EACH ROW EXECUTE FUNCTION moc_private.guard_booking_equipment_status();

CREATE OR REPLACE FUNCTION moc_private.guard_booking_item_allocation()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog
AS $$
DECLARE v_status public.booking_status;
BEGIN
  IF TG_OP = 'UPDATE' AND NEW.booking_id = OLD.booking_id AND NEW.equipment_id = OLD.equipment_id THEN RETURN NEW; END IF;
  SELECT status INTO v_status FROM public.bookings WHERE id = NEW.booking_id FOR UPDATE;
  IF v_status IN ('booked', 'checked_out') THEN
    PERFORM moc_private.assert_booking_equipment_available(NEW.booking_id, ARRAY[NEW.equipment_id]);
  END IF;
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION moc_private.guard_booking_item_allocation() FROM PUBLIC, moc_app, moc_public, moc_worker;
DROP TRIGGER IF EXISTS guard_booking_item_allocation ON public.booking_items;
CREATE TRIGGER guard_booking_item_allocation BEFORE INSERT OR UPDATE OF booking_id, equipment_id
  ON public.booking_items FOR EACH ROW EXECUTE FUNCTION moc_private.guard_booking_item_allocation();
