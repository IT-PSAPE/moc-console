-- Preserve the chosen instants for occurrence zero. Later occurrences still
-- follow the workspace's civil time and the existing PostgreSQL zone rules.
CREATE OR REPLACE FUNCTION moc_private.expand_venue_booking_slots(p_workspace_id uuid, p_slot_starts timestamp with time zone[], p_recurrence jsonb) RETURNS TABLE(occurrence_index integer, slot_start timestamp with time zone, slot_end timestamp with time zone)
    LANGUAGE plpgsql
    SET search_path TO 'pg_catalog', 'public', 'moc_private'
    AS $$
DECLARE
  v_zone text := public.workspace_timezone(p_workspace_id);
  v_start_date date;
BEGIN
  IF coalesce(array_length(p_slot_starts, 1), 0) = 0 THEN
    RAISE EXCEPTION 'Choose at least one time slot.' USING ERRCODE = 'check_violation';
  END IF;
  v_start_date := (p_slot_starts[1] AT TIME ZONE v_zone)::date;

  RETURN QUERY
  SELECT
    recurrence_date.occurrence_index,
    expanded.starts_at,
    expanded.starts_at + interval '30 minutes'
  FROM moc_private.venue_recurrence_dates(v_start_date, p_recurrence) AS recurrence_date
  CROSS JOIN unnest(p_slot_starts) AS initial_slot(slot)
  CROSS JOIN LATERAL (
    SELECT CASE WHEN recurrence_date.occurrence_index = 0 THEN initial_slot.slot
      ELSE (recurrence_date.occurrence_date + (initial_slot.slot AT TIME ZONE v_zone)::time) AT TIME ZONE v_zone
    END AS starts_at
  ) AS expanded;
END;
$$;

-- Let the public command distinguish unavailable catalog entries and slot
-- conflicts from invalid input without interpreting database messages.
CREATE OR REPLACE FUNCTION public.public_submit_venue_booking(p_workspace_id uuid, p_venue_id uuid, p_requested_by text, p_slot_starts timestamp with time zone[], p_event_id uuid DEFAULT NULL::uuid, p_event_other text DEFAULT NULL::text, p_recurrence jsonb DEFAULT NULL::jsonb) RETURNS jsonb
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'pg_catalog', 'public', 'moc_private'
    AS $$
DECLARE
  v_slots timestamptz[];
  v_count integer;
  v_zone text;
  v_local_date date;
  v_booking_id uuid;
  v_tracking text;
  v_starts_at timestamptz;
  v_ends_at timestamptz;
  v_event_other text := nullif(btrim(coalesce(p_event_other, '')), '');
  v_title text;
  v_occurrence_count integer;
  v_conflict_constraint text;
BEGIN
  IF nullif(btrim(p_requested_by), '') IS NULL OR char_length(btrim(p_requested_by)) > 200 THEN
    RAISE EXCEPTION 'Enter who is booking this venue.' USING ERRCODE = 'check_violation';
  END IF;
  IF (p_event_id IS NULL) = (v_event_other IS NULL) THEN
    RAISE EXCEPTION 'Choose an event, or describe it under “Other”.' USING ERRCODE = 'check_violation';
  END IF;
  IF char_length(coalesce(v_event_other, '')) > 120 THEN
    RAISE EXCEPTION 'Keep the event description to 120 characters or fewer.' USING ERRCODE = 'check_violation';
  END IF;

  IF p_event_id IS NOT NULL THEN
    SELECT event.name INTO v_title FROM public.venue_events AS event
    WHERE event.id = p_event_id AND event.workspace_id = p_workspace_id AND event.active;
    IF v_title IS NULL THEN RAISE EXCEPTION 'That event is no longer available.' USING ERRCODE = 'MV001'; END IF;
  ELSE
    v_title := v_event_other;
  END IF;

  IF NOT EXISTS (SELECT 1 FROM public.venues WHERE id = p_venue_id AND workspace_id = p_workspace_id AND active) THEN
    RAISE EXCEPTION 'That venue is no longer available for booking.' USING ERRCODE = 'MV002';
  END IF;

  SELECT array_agg(DISTINCT slot ORDER BY slot) INTO v_slots
  FROM unnest(coalesce(p_slot_starts, ARRAY[]::timestamptz[])) AS slot;
  v_count := coalesce(array_length(v_slots, 1), 0);
  IF v_count = 0 OR v_count > 30 THEN RAISE EXCEPTION 'Choose at least one valid time slot.' USING ERRCODE = 'check_violation'; END IF;
  v_zone := public.workspace_timezone(p_workspace_id);
  v_local_date := (v_slots[1] AT TIME ZONE v_zone)::date;
  IF EXISTS (
    SELECT 1 FROM unnest(v_slots) AS slot
    WHERE NOT EXISTS (SELECT 1 FROM public.venue_slot_grid(p_workspace_id, v_local_date) AS grid WHERE grid.slot_start = slot)
  ) OR v_slots[v_count] <> v_slots[1] + make_interval(mins => 30 * (v_count - 1))
  THEN RAISE EXCEPTION 'Choose one continuous block within the bookable hours.' USING ERRCODE = 'check_violation'; END IF;
  IF v_slots[1] <= now() THEN RAISE EXCEPTION 'Choose a time in the future.' USING ERRCODE = 'check_violation'; END IF;

  DROP TABLE IF EXISTS pg_temp.recurrence_slots;
  CREATE TEMP TABLE recurrence_slots ON COMMIT DROP AS
  SELECT * FROM moc_private.expand_venue_booking_slots(p_workspace_id, v_slots, p_recurrence);
  IF EXISTS (
    SELECT 1 FROM recurrence_slots AS requested
    WHERE requested.slot_start <= now()
      OR NOT EXISTS (
        SELECT 1 FROM public.venue_slot_grid(p_workspace_id, (requested.slot_start AT TIME ZONE v_zone)::date) AS grid
        WHERE grid.slot_start = requested.slot_start
      )
  ) THEN RAISE EXCEPTION 'One or more repeated times are not bookable.' USING ERRCODE = 'check_violation'; END IF;

  SELECT min(slot_start), max(slot_end) FILTER (WHERE occurrence_index = 0), count(DISTINCT occurrence_index)
  INTO v_starts_at, v_ends_at, v_occurrence_count FROM recurrence_slots;
  v_tracking := public.generate_tracking_code('VEN');

  INSERT INTO public.venue_bookings (
    workspace_id, venue_id, event_id, event_other, tracking_code, title,
    requested_by, starts_at, ends_at, recurrence
  ) VALUES (
    p_workspace_id, p_venue_id, p_event_id, v_event_other, v_tracking, v_title,
    btrim(p_requested_by), v_starts_at, v_ends_at, p_recurrence
  ) RETURNING id INTO v_booking_id;

  BEGIN
    INSERT INTO public.venue_booking_slots (venue_booking_id, venue_id, occurrence_index, slot_start, slot_end)
    SELECT v_booking_id, p_venue_id, occurrence_index, slot_start, slot_end FROM recurrence_slots;
  EXCEPTION WHEN unique_violation THEN
    GET STACKED DIAGNOSTICS v_conflict_constraint = CONSTRAINT_NAME;
    IF v_conflict_constraint <> 'venue_booking_slots_active_key' THEN RAISE; END IF;
    RAISE EXCEPTION 'One or more selected times have already been booked. Choose a different time or repeat pattern.' USING ERRCODE = 'MV003';
  END;

  RETURN jsonb_build_object(
    'id', v_booking_id, 'tracking_code', v_tracking, 'title', v_title,
    'starts_at', v_starts_at, 'ends_at', v_ends_at, 'occurrence_count', v_occurrence_count
  );
END;
$$;
