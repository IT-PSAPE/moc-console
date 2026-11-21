-- Forward-only public portal integrity fixes. Keep rejected submissions closed
-- to requester mutations, and expose the calendar zone before a day is chosen.

CREATE OR REPLACE FUNCTION public.api_delete_tracking_submission(p_tracking_code text, p_type text, p_updated_at timestamp with time zone) RETURNS jsonb
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'pg_catalog', 'public'
    AS $$
DECLARE
  v_code text := upper(btrim(p_tracking_code));
  v_request public.requests%ROWTYPE;
  v_booking public.bookings%ROWTYPE;
  v_venue public.venue_bookings%ROWTYPE;
  v_venue_name text;
  v_entity_id uuid;
BEGIN
  IF p_type = 'request' THEN
    SELECT * INTO v_request FROM public.requests WHERE tracking_code = v_code FOR UPDATE;
    IF NOT FOUND THEN RETURN jsonb_build_object('error', 'not_found'); END IF;
    IF v_request.status IN ('completed', 'archived') THEN RETURN jsonb_build_object('error', 'locked'); END IF;
    IF v_request.updated_at IS DISTINCT FROM p_updated_at THEN RETURN jsonb_build_object('error', 'stale'); END IF;
    INSERT INTO public.notification_outbox (workspace_id, event_type, entity_type, entity_id, event_key, payload)
    VALUES (
      v_request.workspace_id, 'request.requester_deleted', 'request', v_request.id,
      format('request.requester_deleted:%s:%s', v_request.id, gen_random_uuid()),
      jsonb_build_object(
        'title', v_request.title, 'status', v_request.status::text,
        'requesterName', v_request.requested_by, 'trackingCode', v_code,
        'changeSummary', 'Deleted by requester'
      )
    );
    v_entity_id := v_request.id;
    DELETE FROM public.requests WHERE id = v_request.id;

  ELSIF p_type = 'booking' THEN
    SELECT * INTO v_booking FROM public.bookings WHERE tracking_code = v_code FOR UPDATE;
    IF NOT FOUND THEN RETURN jsonb_build_object('error', 'not_found'); END IF;
    IF v_booking.status::text <> 'booked' OR v_booking.checked_out_at <= now() THEN RETURN jsonb_build_object('error', 'locked'); END IF;
    IF v_booking.updated_at IS DISTINCT FROM p_updated_at THEN RETURN jsonb_build_object('error', 'stale'); END IF;
    INSERT INTO public.notification_outbox (workspace_id, event_type, entity_type, entity_id, event_key, payload)
    VALUES (
      v_booking.workspace_id, 'booking.requester_deleted', 'booking', v_booking.id,
      format('booking.requester_deleted:%s:%s', v_booking.id, gen_random_uuid()),
      jsonb_build_object(
        'title', v_booking.title, 'status', v_booking.status::text,
        'requesterName', v_booking.booked_by, 'trackingCode', v_code,
        'changeSummary', 'Deleted by requester'
      )
    );
    v_entity_id := v_booking.id;
    DELETE FROM public.bookings WHERE id = v_booking.id;

  ELSIF p_type = 'venue_booking' THEN
    SELECT * INTO v_venue FROM public.venue_bookings WHERE tracking_code = v_code FOR UPDATE;
    IF NOT FOUND THEN RETURN jsonb_build_object('error', 'not_found'); END IF;
    IF v_venue.status IN ('cancelled', 'rejected') OR v_venue.starts_at <= now() THEN RETURN jsonb_build_object('error', 'locked'); END IF;
    IF v_venue.updated_at IS DISTINCT FROM p_updated_at THEN RETURN jsonb_build_object('error', 'stale'); END IF;
    SELECT name INTO v_venue_name FROM public.venues WHERE id = v_venue.venue_id;
    INSERT INTO public.notification_outbox (workspace_id, event_type, entity_type, entity_id, event_key, payload)
    VALUES (
      v_venue.workspace_id, 'venue_booking.requester_deleted', 'venue_booking', v_venue.id,
      format('venue_booking.requester_deleted:%s:%s', v_venue.id, gen_random_uuid()),
      jsonb_build_object(
        'title', v_venue.title, 'requesterName', v_venue.requested_by, 'trackingCode', v_code,
        'venueName', v_venue_name, 'startsAt', v_venue.starts_at, 'endsAt', v_venue.ends_at,
        'changeSummary', 'Deleted by requester'
      )
    );
    v_entity_id := v_venue.id;
    DELETE FROM public.venue_bookings WHERE id = v_venue.id;
  ELSE
    RETURN jsonb_build_object('error', 'not_found');
  END IF;

  RETURN jsonb_build_object('entityId', v_entity_id);
END;
$$;

CREATE OR REPLACE FUNCTION public.public_venue_catalog(p_workspace_id uuid) RETURNS jsonb
  LANGUAGE sql STABLE SECURITY DEFINER
  SET search_path TO 'pg_catalog', 'public'
  AS $$
    SELECT jsonb_build_object(
      'timeZone', public.workspace_timezone(p_workspace_id),
      'venues', coalesce((SELECT jsonb_agg(to_jsonb(venue)) FROM public.public_list_venues(p_workspace_id) AS venue), '[]'::jsonb)
    );
  $$;
REVOKE ALL ON FUNCTION public.public_venue_catalog(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.public_venue_catalog(uuid) TO moc_public, moc_app, moc_worker;

