-- Install after public-booking-intent.sql. Requested equipment gains a per-label quantity.
-- Labels stay in requested_equipment; quantities live beside them so existing rows,
-- older clients and the staff allocation flow keep working. A missing quantity means 1.
ALTER TABLE public.bookings
  ADD COLUMN IF NOT EXISTS requested_equipment_quantities jsonb NOT NULL DEFAULT '{}'::jsonb;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = 'public.bookings'::regclass AND conname = 'bookings_requested_equipment_quantities_object'
  ) THEN
    ALTER TABLE public.bookings ADD CONSTRAINT bookings_requested_equipment_quantities_object
      CHECK (jsonb_typeof(requested_equipment_quantities) = 'object');
  END IF;
END $$;

-- Returns one whole-number quantity (1-99) for every label, defaulting to 1.
-- Returns NULL when a quantity is invalid or names a label that was not requested.
CREATE OR REPLACE FUNCTION moc_private.requested_equipment_quantities(p_labels text[], p_quantities jsonb) RETURNS jsonb
LANGUAGE sql IMMUTABLE SET search_path = pg_catalog
AS $$
  SELECT CASE
    WHEN p_quantities IS NOT NULL AND jsonb_typeof(p_quantities) <> 'object' THEN NULL
    WHEN EXISTS (
      SELECT 1 FROM jsonb_each(coalesce(p_quantities, '{}'::jsonb)) AS entry(key, value)
      WHERE NOT entry.key = ANY(coalesce(p_labels, ARRAY[]::text[]))
        OR jsonb_typeof(entry.value) <> 'number' OR entry.value::text !~ '^[1-9][0-9]?$'
    ) THEN NULL
    ELSE coalesce(
      (SELECT jsonb_object_agg(label, coalesce(p_quantities -> label, '1'::jsonb)) FROM unnest(p_labels) AS label),
      '{}'::jsonb
    )
  END;
$$;
REVOKE ALL ON FUNCTION moc_private.requested_equipment_quantities(text[], jsonb) FROM PUBLIC, moc_app, moc_public, moc_worker;


-- Replace the eight-argument form; the new trailing argument defaults to NULL so
-- API code deployed before this migration keeps calling it with eight arguments.
DROP FUNCTION IF EXISTS public.public_submit_booking_batch(uuid,text,uuid[],text,timestamptz,timestamptz,text[],text);

CREATE OR REPLACE FUNCTION public.public_submit_booking_batch(p_workspace_id uuid, p_title text, p_equipment_ids uuid[], p_booked_by text, p_checked_out_at timestamp with time zone, p_expected_return_at timestamp with time zone, p_requested_equipment text[], p_other_equipment text, p_requested_quantities jsonb DEFAULT NULL::jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public'
AS $$
DECLARE
  v_booking_id uuid;
  v_tracking text;
  v_requested text[];
  v_quantities jsonb;
  v_other text := CASE WHEN p_other_equipment ~ '[^[:space:]]' THEN btrim(p_other_equipment) END;
BEGIN
  -- Existing keyed receipts return before public_submit_once calls this function.
  IF coalesce(cardinality(p_equipment_ids), 0) > 0 THEN
    RAISE EXCEPTION 'Equipment is assigned by staff after submission.' USING ERRCODE = 'check_violation';
  END IF;

  SELECT coalesce(array_agg(DISTINCT btrim(item) ORDER BY btrim(item)), ARRAY[]::text[])
    INTO v_requested
  FROM unnest(coalesce(p_requested_equipment, ARRAY[]::text[])) AS item
  WHERE item ~ '[^[:space:]]';

  v_quantities := moc_private.requested_equipment_quantities(v_requested, nullif(p_requested_quantities, 'null'::jsonb));

  IF v_quantities IS NULL OR nullif(btrim(p_title), '') IS NULL OR char_length(btrim(p_title)) > 120
    OR nullif(btrim(p_booked_by), '') IS NULL OR char_length(btrim(p_booked_by)) > 200
    OR p_checked_out_at <= now()
    OR p_expected_return_at <= p_checked_out_at
    OR coalesce(array_length(v_requested, 1), 0) > 50
    OR EXISTS (SELECT 1 FROM unnest(v_requested) AS requested(item) WHERE char_length(item) > 120)
    OR char_length(coalesce(p_other_equipment, '')) > 1000
    OR (coalesce(array_length(v_requested, 1), 0) = 0 AND v_other IS NULL)
  THEN
    RAISE EXCEPTION 'Enter valid booking details.' USING ERRCODE = 'check_violation';
  END IF;

  v_tracking := public.generate_tracking_code('BKG');
  INSERT INTO public.bookings (
    workspace_id, tracking_code, title, booked_by, checked_out_at,
    expected_return_at, requested_equipment, requested_equipment_quantities, other_equipment
  ) VALUES (
    p_workspace_id, v_tracking, btrim(p_title), btrim(p_booked_by), p_checked_out_at,
    p_expected_return_at, v_requested, v_quantities, v_other
  ) RETURNING id INTO v_booking_id;

  RETURN jsonb_build_object(
    'booking_id', v_booking_id,
    'tracking_code', v_tracking,
    'title', btrim(p_title)
  );
END;
$$;

REVOKE ALL ON FUNCTION public.public_submit_booking_batch(uuid,text,uuid[],text,timestamptz,timestamptz,text[],text,jsonb) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.public_submit_booking_batch(uuid,text,uuid[],text,timestamptz,timestamptz,text[],text,jsonb) TO moc_public, moc_app, moc_worker;

CREATE OR REPLACE FUNCTION public.public_submit_once(p_workspace_id uuid, p_kind text, p_submission_id uuid, p_data jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog'
AS $$
DECLARE
  v_saved moc_private.public_submission_receipts%ROWTYPE;
  v_result jsonb;
  v_hash bytea := sha256(convert_to(p_data::text, 'UTF8'));
  v_id uuid;
BEGIN
  IF p_workspace_id IS NULL OR p_submission_id IS NULL OR p_kind IS NULL
    OR p_kind NOT IN ('request', 'booking', 'venue') OR p_data IS NULL OR jsonb_typeof(p_data) <> 'object'
  THEN
    RAISE EXCEPTION 'Enter valid submission details.' USING ERRCODE = 'check_violation';
  END IF;

  -- The transaction lock covers creation, receipt persistence and simultaneous retries.
  PERFORM pg_advisory_xact_lock(hashtextextended('public-submission:' || p_workspace_id || ':' || p_kind || ':' || p_submission_id, 0));
  SELECT * INTO v_saved FROM moc_private.public_submission_receipts
    WHERE workspace_id = p_workspace_id AND kind = p_kind AND submission_id = p_submission_id;
  IF FOUND THEN
    IF coalesce(v_saved.request_id, v_saved.booking_id, v_saved.venue_booking_id) IS NULL THEN
      RAISE EXCEPTION 'This draft was already submitted and has since been removed. Start a new submission if you still need it.';
    END IF;
    RETURN v_saved.receipt || jsonb_build_object('details_changed', v_saved.payload_hash <> v_hash);
  END IF;

  CASE p_kind
    WHEN 'request' THEN
      v_result := public.public_submit_request(p_workspace_id, p_data->>'title', p_data->>'category',
        (p_data->>'dueDate')::timestamptz, p_data->>'requestedBy', p_data->>'who', p_data->>'what',
        p_data->>'whenText', p_data->>'whereText', p_data->>'why', p_data->>'how', p_data->>'flow');
      v_result := v_result || jsonb_build_object('title', btrim(p_data->>'title'));
      v_id := (v_result->>'id')::uuid;
    WHEN 'booking' THEN
      v_result := public.public_submit_booking_batch(p_workspace_id, p_data->>'title',
        ARRAY(SELECT jsonb_array_elements_text(p_data->'equipmentIds'))::uuid[],
        p_data->>'bookedBy', (p_data->>'checkedOutAt')::timestamptz, (p_data->>'expectedReturnAt')::timestamptz,
        ARRAY(SELECT jsonb_array_elements_text(p_data->'requestedEquipment')), p_data->>'otherEquipment',
        nullif(p_data->'requestedEquipmentQuantities', 'null'::jsonb));
      v_id := (v_result->>'booking_id')::uuid;
    WHEN 'venue' THEN
      v_result := public.public_submit_venue_booking(p_workspace_id, (p_data->>'venueId')::uuid,
        p_data->>'requestedBy', ARRAY(SELECT jsonb_array_elements_text(p_data->'slotStarts'))::timestamptz[],
        (p_data->>'eventId')::uuid, p_data->>'eventOther', nullif(p_data->'recurrence', 'null'::jsonb));
      v_id := (v_result->>'id')::uuid;
  END CASE;

  INSERT INTO moc_private.public_submission_receipts
    (workspace_id, kind, submission_id, request_id, booking_id, venue_booking_id, payload_hash, receipt)
  VALUES (p_workspace_id, p_kind, p_submission_id,
    CASE WHEN p_kind = 'request' THEN v_id END, CASE WHEN p_kind = 'booking' THEN v_id END,
    CASE WHEN p_kind = 'venue' THEN v_id END, v_hash, v_result);
  RETURN v_result || jsonb_build_object('details_changed', false);
END;
$$;

CREATE OR REPLACE FUNCTION public.api_lookup_tracking_submission(p_tracking_code text)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public'
AS $$
DECLARE
  v_code text := upper(btrim(p_tracking_code));
  v_result jsonb;
BEGIN
  SELECT jsonb_build_object(
    'type', 'request', 'id', request.id, 'trackingCode', request.tracking_code,
    'title', request.title, 'status', request.status::text,
    'category', request.category, 'categoryName', category.name,
    'requestedBy', request.requested_by, 'dueDate', request.due_date,
    'who', request.who, 'what', request.what, 'whenText', request.when_text,
    'whereText', request.where_text, 'why', request.why, 'how', request.how,
    'flow', request.flow,
    'createdAt', request.created_at, 'updatedAt', request.updated_at
  ) INTO v_result
  FROM public.requests AS request
  JOIN public.request_categories AS category
    ON category.workspace_id = request.workspace_id AND category.key = request.category
  WHERE request.tracking_code = v_code;
  IF v_result IS NOT NULL THEN RETURN v_result; END IF;

  SELECT jsonb_build_object(
    'type', 'booking', 'id', booking.id, 'trackingCode', booking.tracking_code,
    'title', booking.title, 'status', booking.status::text, 'bookedBy', booking.booked_by,
    'checkedOutAt', booking.checked_out_at, 'expectedReturnAt', booking.expected_return_at,
    'returnedAt', booking.returned_at,
    'requestedEquipment', to_jsonb(booking.requested_equipment),
    'requestedEquipmentQuantities', coalesce(moc_private.requested_equipment_quantities(booking.requested_equipment, booking.requested_equipment_quantities), '{}'::jsonb),
    'otherEquipment', coalesce(booking.other_equipment, ''),
    'createdAt', booking.created_at, 'updatedAt', booking.updated_at,
    'items', (
      SELECT coalesce(jsonb_agg(jsonb_build_object(
        'id', item.id, 'equipmentId', equipment.id, 'equipmentName', equipment.name,
        'equipmentCategory', equipment.category::text
      ) ORDER BY equipment.name), '[]'::jsonb)
      FROM public.booking_items AS item
      JOIN public.equipment AS equipment ON equipment.id = item.equipment_id
      WHERE item.booking_id = booking.id
    )
  ) INTO v_result
  FROM public.bookings AS booking
  WHERE booking.tracking_code = v_code;
  IF v_result IS NOT NULL THEN RETURN v_result; END IF;

  SELECT jsonb_build_object(
    'type', 'venue_booking', 'id', booking.id, 'trackingCode', booking.tracking_code,
    'title', booking.title,
    'status', public.venue_booking_phase(booking.status, booking.starts_at, booking.ends_at),
    'requestedBy', booking.requested_by, 'venueId', booking.venue_id,
    'venueName', venue.name, 'venueDescription', venue.description,
    'eventId', booking.event_id, 'eventName', event.name, 'eventOther', booking.event_other,
    'timeZone', public.workspace_timezone(booking.workspace_id),
    'startsAt', booking.starts_at, 'endsAt', booking.ends_at,
    'createdAt', booking.created_at, 'updatedAt', booking.updated_at,
    'slotStarts', (
      SELECT coalesce(jsonb_agg(slot.slot_start ORDER BY slot.slot_start), '[]'::jsonb)
      FROM public.venue_booking_slots AS slot
      WHERE slot.venue_booking_id = booking.id
    )
  ) INTO v_result
  FROM public.venue_bookings AS booking
  JOIN public.venues AS venue ON venue.id = booking.venue_id
  LEFT JOIN public.venue_events AS event ON event.id = booking.event_id
  WHERE booking.tracking_code = v_code;

  RETURN v_result;
END;
$$;

CREATE OR REPLACE FUNCTION public.api_update_tracking_submission(p_tracking_code text, p_type text, p_updated_at timestamp with time zone, p_data jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public'
AS $$
DECLARE
  v_code text := upper(btrim(p_tracking_code));
  v_request public.requests%ROWTYPE;
  v_booking public.bookings%ROWTYPE;
  v_venue public.venue_bookings%ROWTYPE;
  v_entity_id uuid;
  v_workspace_id uuid;
  v_change_summary text;
  v_requested text[];
  v_quantities jsonb;
  v_other text;
  v_venue_id uuid;
  v_event_id uuid;
  v_event_other text;
  v_title text;
  v_venue_name text;
  v_slots timestamptz[];
  v_count integer;
  v_zone text;
  v_starts_at timestamptz;
  v_ends_at timestamptz;
BEGIN
  IF jsonb_typeof(p_data) <> 'object' THEN RETURN jsonb_build_object('error', 'invalid'); END IF;

  IF p_type = 'request' THEN
    SELECT * INTO v_request FROM public.requests WHERE tracking_code = v_code FOR UPDATE;
    IF NOT FOUND THEN RETURN jsonb_build_object('error', 'not_found'); END IF;
    IF v_request.status IN ('completed', 'archived') THEN RETURN jsonb_build_object('error', 'locked'); END IF;
    IF v_request.updated_at IS DISTINCT FROM p_updated_at THEN RETURN jsonb_build_object('error', 'stale'); END IF;
    IF NOT EXISTS (
      SELECT 1 FROM public.request_categories
      WHERE workspace_id = v_request.workspace_id
        AND key = p_data->>'category'
        AND (active OR key = v_request.category)
    ) THEN RETURN jsonb_build_object('error', 'invalid'); END IF;
    IF nullif(btrim(p_data->>'title'), '') IS NULL OR char_length(btrim(p_data->>'title')) > 120
      OR nullif(btrim(p_data->>'requestedBy'), '') IS NULL OR char_length(btrim(p_data->>'requestedBy')) > 200
      OR nullif(btrim(p_data->>'who'), '') IS NULL OR char_length(p_data->>'who') > 4000
      OR nullif(btrim(p_data->>'what'), '') IS NULL OR char_length(p_data->>'what') > 4000
      OR nullif(btrim(p_data->>'whenText'), '') IS NULL OR char_length(p_data->>'whenText') > 4000
      OR nullif(btrim(p_data->>'whereText'), '') IS NULL OR char_length(p_data->>'whereText') > 4000
      OR nullif(btrim(p_data->>'why'), '') IS NULL OR char_length(p_data->>'why') > 4000
      OR nullif(btrim(p_data->>'how'), '') IS NULL OR char_length(p_data->>'how') > 4000
      OR char_length(coalesce(p_data->>'flow', '')) > 10000
    THEN RETURN jsonb_build_object('error', 'invalid'); END IF;

    v_change_summary := concat_ws(', ',
      CASE WHEN v_request.title IS DISTINCT FROM btrim(p_data->>'title') THEN 'title' END,
      CASE WHEN v_request.requested_by IS DISTINCT FROM btrim(p_data->>'requestedBy') THEN 'requester' END,
      CASE WHEN v_request.category IS DISTINCT FROM p_data->>'category' THEN 'category' END,
      CASE WHEN v_request.due_date IS DISTINCT FROM (p_data->>'dueDate')::timestamptz THEN 'due date' END,
      CASE WHEN v_request.who IS DISTINCT FROM btrim(p_data->>'who') OR v_request.what IS DISTINCT FROM btrim(p_data->>'what')
        OR v_request.when_text IS DISTINCT FROM btrim(p_data->>'whenText') OR v_request.where_text IS DISTINCT FROM btrim(p_data->>'whereText')
        OR v_request.why IS DISTINCT FROM btrim(p_data->>'why') OR v_request.how IS DISTINCT FROM btrim(p_data->>'how') THEN 'request details' END,
      CASE WHEN coalesce(v_request.flow, '') IS DISTINCT FROM btrim(p_data->>'flow') THEN 'flow' END
    );

    UPDATE public.requests SET
      title = btrim(p_data->>'title'), requested_by = btrim(p_data->>'requestedBy'),
      category = p_data->>'category', due_date = (p_data->>'dueDate')::timestamptz,
      who = btrim(p_data->>'who'), what = btrim(p_data->>'what'), when_text = btrim(p_data->>'whenText'),
      where_text = btrim(p_data->>'whereText'), why = btrim(p_data->>'why'), how = btrim(p_data->>'how'),
      flow = nullif(btrim(p_data->>'flow'), '')
    WHERE id = v_request.id;

    INSERT INTO public.notification_outbox (workspace_id, event_type, entity_type, entity_id, event_key, payload)
    VALUES (
      v_request.workspace_id, 'request.requester_updated', 'request', v_request.id,
      format('request.requester_updated:%s:%s', v_request.id, gen_random_uuid()),
      jsonb_build_object(
        'title', btrim(p_data->>'title'), 'status', v_request.status::text,
        'requesterName', btrim(p_data->>'requestedBy'), 'trackingCode', v_code,
        'changeSummary', coalesce(nullif(v_change_summary, ''), 'Submission details')
      )
    );
    v_entity_id := v_request.id;

  ELSIF p_type = 'booking' THEN
    SELECT * INTO v_booking FROM public.bookings WHERE tracking_code = v_code FOR UPDATE;
    IF NOT FOUND THEN RETURN jsonb_build_object('error', 'not_found'); END IF;
    IF v_booking.status::text <> 'booked' OR v_booking.checked_out_at <= now() THEN RETURN jsonb_build_object('error', 'locked'); END IF;
    IF v_booking.updated_at IS DISTINCT FROM p_updated_at THEN RETURN jsonb_build_object('error', 'stale'); END IF;

    SELECT coalesce(array_agg(DISTINCT btrim(item) ORDER BY btrim(item)), ARRAY[]::text[])
      INTO v_requested
    FROM jsonb_array_elements_text(p_data->'requestedEquipment') AS item
    WHERE item ~ '[^[:space:]]';
    -- Older clients omit quantities: keep the stored ones for the labels still requested.
    v_quantities := moc_private.requested_equipment_quantities(v_requested, CASE
      WHEN p_data ? 'requestedEquipmentQuantities' THEN nullif(p_data->'requestedEquipmentQuantities', 'null'::jsonb)
      ELSE (SELECT jsonb_object_agg(entry.key, entry.value)
        FROM jsonb_each(v_booking.requested_equipment_quantities) AS entry(key, value)
        WHERE entry.key = ANY(v_requested))
    END);
    v_other := CASE WHEN (p_data->>'otherEquipment') ~ '[^[:space:]]' THEN btrim(p_data->>'otherEquipment') END;
    IF v_quantities IS NULL OR nullif(btrim(p_data->>'title'), '') IS NULL OR char_length(btrim(p_data->>'title')) > 120
      OR nullif(btrim(p_data->>'bookedBy'), '') IS NULL OR char_length(btrim(p_data->>'bookedBy')) > 200
      OR (p_data->>'checkedOutAt')::timestamptz <= now()
      OR (p_data->>'expectedReturnAt')::timestamptz <= (p_data->>'checkedOutAt')::timestamptz
      OR coalesce(array_length(v_requested, 1), 0) > 50
      OR EXISTS (SELECT 1 FROM unnest(v_requested) AS requested(item) WHERE char_length(item) > 120)
      OR char_length(coalesce(p_data->>'otherEquipment', '')) > 1000
    THEN RETURN jsonb_build_object('error', 'invalid'); END IF;

    -- An already allocated legacy booking may keep its original blank intent.
    IF cardinality(v_requested) = 0 AND v_other IS NULL THEN
      IF cardinality(v_booking.requested_equipment) <> 0
        OR v_booking.other_equipment ~ '[^[:space:]]'
        OR NOT EXISTS (SELECT 1 FROM public.booking_items WHERE booking_id = v_booking.id)
      THEN RETURN jsonb_build_object('error', 'invalid'); END IF;
      v_other := v_booking.other_equipment;
    END IF;

    v_change_summary := concat_ws(', ',
      CASE WHEN v_booking.title IS DISTINCT FROM btrim(p_data->>'title') THEN 'title' END,
      CASE WHEN v_booking.booked_by IS DISTINCT FROM btrim(p_data->>'bookedBy') THEN 'requester' END,
      CASE WHEN v_booking.checked_out_at IS DISTINCT FROM (p_data->>'checkedOutAt')::timestamptz
        OR v_booking.expected_return_at IS DISTINCT FROM (p_data->>'expectedReturnAt')::timestamptz THEN 'booking dates' END,
      CASE WHEN v_booking.requested_equipment IS DISTINCT FROM v_requested OR v_booking.other_equipment IS DISTINCT FROM v_other
        OR moc_private.requested_equipment_quantities(v_booking.requested_equipment, v_booking.requested_equipment_quantities) IS DISTINCT FROM v_quantities THEN 'equipment' END
    );

    UPDATE public.bookings SET
      title = btrim(p_data->>'title'), booked_by = btrim(p_data->>'bookedBy'),
      checked_out_at = (p_data->>'checkedOutAt')::timestamptz,
      expected_return_at = (p_data->>'expectedReturnAt')::timestamptz,
      requested_equipment = v_requested, requested_equipment_quantities = v_quantities, other_equipment = v_other
    WHERE id = v_booking.id;

    INSERT INTO public.notification_outbox (workspace_id, event_type, entity_type, entity_id, event_key, payload)
    VALUES (
      v_booking.workspace_id, 'booking.requester_updated', 'booking', v_booking.id,
      format('booking.requester_updated:%s:%s', v_booking.id, gen_random_uuid()),
      jsonb_build_object(
        'title', btrim(p_data->>'title'), 'status', v_booking.status::text,
        'requesterName', btrim(p_data->>'bookedBy'), 'trackingCode', v_code,
        'changeSummary', coalesce(nullif(v_change_summary, ''), 'Submission details')
      )
    );
    v_entity_id := v_booking.id;

  ELSIF p_type = 'venue_booking' THEN
    SELECT * INTO v_venue FROM public.venue_bookings WHERE tracking_code = v_code FOR UPDATE;
    IF NOT FOUND THEN RETURN jsonb_build_object('error', 'not_found'); END IF;
    IF v_venue.status = 'cancelled' OR v_venue.starts_at <= now() THEN RETURN jsonb_build_object('error', 'locked'); END IF;
    IF v_venue.updated_at IS DISTINCT FROM p_updated_at THEN RETURN jsonb_build_object('error', 'stale'); END IF;

    v_venue_id := (p_data->>'venueId')::uuid;
    v_event_id := nullif(p_data->>'eventId', '')::uuid;
    v_event_other := nullif(btrim(p_data->>'eventOther'), '');
    IF (v_event_id IS NULL) = (v_event_other IS NULL) THEN RETURN jsonb_build_object('error', 'invalid'); END IF;

    SELECT venue.name INTO v_venue_name
    FROM public.venues AS venue
    WHERE venue.id = v_venue_id AND venue.workspace_id = v_venue.workspace_id
      AND (venue.active OR venue.id = v_venue.venue_id);
    IF v_venue_name IS NULL THEN RETURN jsonb_build_object('error', 'invalid'); END IF;

    IF v_event_id IS NOT NULL THEN
      SELECT event.name INTO v_title
      FROM public.venue_events AS event
      WHERE event.id = v_event_id AND event.workspace_id = v_venue.workspace_id
        AND (event.active OR event.id = v_venue.event_id);
      IF v_title IS NULL THEN RETURN jsonb_build_object('error', 'invalid'); END IF;
    ELSE
      v_title := left(v_event_other, 120);
    END IF;

    SELECT array_agg(DISTINCT slot ORDER BY slot) INTO v_slots
    FROM (
      SELECT value::timestamptz AS slot
      FROM jsonb_array_elements_text(p_data->'slotStarts')
    ) AS requested_slots;
    v_count := coalesce(array_length(v_slots, 1), 0);
    IF v_count = 0 OR v_slots[1] <= now() THEN RETURN jsonb_build_object('error', 'invalid'); END IF;
    v_zone := public.workspace_timezone(v_venue.workspace_id);
    PERFORM moc_private.validated_venue_booking_slots(v_zone, v_slots, NULL);

    v_starts_at := v_slots[1];
    v_ends_at := v_slots[v_count] + interval '30 minutes';
    v_change_summary := concat_ws(', ',
      CASE WHEN v_venue.requested_by IS DISTINCT FROM btrim(p_data->>'requestedBy') THEN 'requester' END,
      CASE WHEN v_venue.venue_id IS DISTINCT FROM v_venue_id THEN 'venue' END,
      CASE WHEN v_venue.event_id IS DISTINCT FROM v_event_id OR v_venue.event_other IS DISTINCT FROM v_event_other THEN 'event' END,
      CASE WHEN v_venue.starts_at IS DISTINCT FROM v_starts_at OR v_venue.ends_at IS DISTINCT FROM v_ends_at THEN 'booking time' END
    );

    DELETE FROM public.venue_booking_slots WHERE venue_booking_id = v_venue.id;
    UPDATE public.venue_bookings SET
      venue_id = v_venue_id, event_id = v_event_id, event_other = v_event_other,
      title = v_title, requested_by = btrim(p_data->>'requestedBy'),
      starts_at = v_starts_at, ends_at = v_ends_at
    WHERE id = v_venue.id;
    INSERT INTO public.venue_booking_slots (venue_booking_id, venue_id, slot_start, slot_end)
    SELECT v_venue.id, v_venue_id, slot, slot + interval '30 minutes' FROM unnest(v_slots) AS slot;

    INSERT INTO public.notification_outbox (workspace_id, event_type, entity_type, entity_id, event_key, payload)
    VALUES (
      v_venue.workspace_id, 'venue_booking.requester_updated', 'venue_booking', v_venue.id,
      format('venue_booking.requester_updated:%s:%s', v_venue.id, gen_random_uuid()),
      jsonb_build_object(
        'title', v_title, 'requesterName', btrim(p_data->>'requestedBy'), 'trackingCode', v_code,
        'venueName', v_venue_name, 'startsAt', v_starts_at, 'endsAt', v_ends_at,
        'changeSummary', coalesce(nullif(v_change_summary, ''), 'Submission details')
      )
    );
    RETURN jsonb_build_object('entityId', v_venue.id,
      'submission', moc_private.lookup_tracking_venue_booking_for_zone(v_code, v_zone) - 'recurrence' - 'occurrences');
  ELSE
    RETURN jsonb_build_object('error', 'not_found');
  END IF;

  RETURN jsonb_build_object(
    'entityId', v_entity_id,
    'submission', public.api_lookup_tracking_submission(v_code)
  );
EXCEPTION
  WHEN check_violation OR not_null_violation OR foreign_key_violation OR unique_violation OR invalid_text_representation THEN
    RETURN jsonb_build_object('error', 'invalid');
END;
$$;

-- Quantity edits join the booking's audit trail beside the requested labels.
DROP TRIGGER IF EXISTS record_item_activity ON public.bookings;
DROP TRIGGER IF EXISTS record_item_deletion_activity ON public.bookings;
CREATE TRIGGER record_item_activity AFTER INSERT OR UPDATE ON public.bookings FOR EACH ROW EXECUTE FUNCTION moc_private.record_item_activity('booking', 'title,booked_by,checked_out_at,actual_checked_out_at,expected_return_at,returned_at,status,requested_equipment,requested_equipment_quantities,other_equipment,request_id');
CREATE TRIGGER record_item_deletion_activity BEFORE DELETE ON public.bookings FOR EACH ROW EXECUTE FUNCTION moc_private.record_item_activity('booking', 'title,booked_by,checked_out_at,actual_checked_out_at,expected_return_at,returned_at,status,requested_equipment,requested_equipment_quantities,other_equipment,request_id');
