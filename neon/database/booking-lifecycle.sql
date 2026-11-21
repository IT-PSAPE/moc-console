-- Keep the scheduled checkout in checked_out_at and record collection separately.
-- Historical rows may only have one checkout date. Keep that date without
-- inferring an actual checkout that the stored data cannot establish.
ALTER TABLE public.bookings ADD COLUMN IF NOT EXISTS actual_checked_out_at timestamptz;

CREATE OR REPLACE FUNCTION moc_private.record_booking_checkout()
RETURNS trigger LANGUAGE plpgsql SET search_path = pg_catalog
AS $$
BEGIN
  IF NEW.status = 'checked_out' THEN
    NEW.actual_checked_out_at := clock_timestamp();
  ELSIF NEW.status = 'booked' THEN
    NEW.actual_checked_out_at := NULL;
  END IF;
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION moc_private.record_booking_checkout() FROM PUBLIC, moc_app, moc_public, moc_worker;
DROP TRIGGER IF EXISTS record_booking_checkout ON public.bookings;
CREATE TRIGGER record_booking_checkout BEFORE UPDATE OF status ON public.bookings
  FOR EACH ROW WHEN (NEW.status IS DISTINCT FROM OLD.status)
  EXECUTE FUNCTION moc_private.record_booking_checkout();

-- Booking checkout uses the same timestamp trigger as the Console.
CREATE OR REPLACE FUNCTION public.api_apply_telegram_action(p_telegram_user_id text, p_entity_type text, p_entity_id uuid, p_action text) RETURNS jsonb
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'pg_catalog', 'public'
    AS $$
DECLARE
  v_user_id      uuid;
  v_user_name    text;
  v_workspace_id uuid;
  v_status       text;
  v_next         text;
BEGIN
  SELECT id, coalesce(nullif(btrim(concat_ws(' ', name, surname)), ''), email)
    INTO v_user_id, v_user_name
  FROM public.users
  WHERE telegram_chat_id = btrim(p_telegram_user_id);

  IF v_user_id IS NULL THEN
    RETURN jsonb_build_object('error', 'not_linked');
  END IF;

  IF p_entity_type = 'request' THEN
    SELECT workspace_id, status::text INTO v_workspace_id, v_status
    FROM public.requests WHERE id = p_entity_id FOR UPDATE;
  ELSIF p_entity_type = 'booking' THEN
    SELECT workspace_id, status::text INTO v_workspace_id, v_status
    FROM public.bookings WHERE id = p_entity_id FOR UPDATE;
  ELSIF p_entity_type = 'venue_booking' THEN
    SELECT workspace_id, status::text INTO v_workspace_id, v_status
    FROM public.venue_bookings WHERE id = p_entity_id FOR UPDATE;
  ELSE
    RETURN jsonb_build_object('error', 'invalid_action');
  END IF;

  IF v_workspace_id IS NULL THEN
    RETURN jsonb_build_object('error', 'not_found');
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM public.workspace_users AS membership
    JOIN public.roles AS role ON role.id = membership.role_id
    WHERE membership.workspace_id = v_workspace_id
      AND membership.user_id = v_user_id
      AND role.can_update
  ) THEN
    RETURN jsonb_build_object('error', 'forbidden');
  END IF;

  v_next := CASE
    WHEN p_entity_type = 'request' AND p_action = 'start'
      AND v_status = 'not_started' THEN 'in_progress'
    WHEN p_entity_type = 'request' AND p_action = 'complete'
      AND v_status IN ('not_started', 'in_progress') THEN 'completed'
    WHEN p_entity_type = 'booking' AND p_action = 'check_out'
      AND v_status = 'booked' THEN 'checked_out'
    WHEN p_entity_type = 'booking' AND p_action = 'return'
      AND v_status = 'checked_out' THEN 'returned'
    WHEN p_entity_type = 'venue_booking' AND p_action = 'approve'
      AND v_status = 'auto' THEN 'approved'
    WHEN p_entity_type = 'venue_booking' AND p_action = 'reject'
      AND v_status IN ('auto', 'approved') THEN 'rejected'
  END;

  IF v_next IS NULL THEN
    RETURN jsonb_build_object('error', 'invalid_transition', 'status', v_status,
      'workspaceId', v_workspace_id);
  END IF;

  PERFORM set_config('moc.user_id', v_user_id::text, true);
  PERFORM set_config('moc.suppress_item_notifications', 'on', true);

  IF p_entity_type = 'request' THEN
    UPDATE public.requests SET status = v_next::public.request_status WHERE id = p_entity_id;
  ELSIF p_entity_type = 'booking' AND v_next = 'checked_out' THEN
    UPDATE public.bookings SET status = 'checked_out' WHERE id = p_entity_id;
  ELSIF p_entity_type = 'booking' THEN
    UPDATE public.bookings SET status = 'returned', returned_at = clock_timestamp() WHERE id = p_entity_id;
  ELSIF v_next = 'approved' THEN
    UPDATE public.venue_bookings
    SET status = 'approved', approved_at = now(), approved_by = v_user_id,
        rejected_at = NULL, rejected_by = NULL
    WHERE id = p_entity_id;
  ELSE
    UPDATE public.venue_bookings
    SET status = 'rejected', rejected_at = now(), rejected_by = v_user_id,
        approved_at = NULL, approved_by = NULL
    WHERE id = p_entity_id;
  END IF;

  PERFORM set_config('moc.suppress_item_notifications', '', true);

  RETURN jsonb_build_object('workspaceId', v_workspace_id, 'previousStatus', v_status,
    'status', v_next, 'actorId', v_user_id, 'actorName', v_user_name);
END;
$$;
