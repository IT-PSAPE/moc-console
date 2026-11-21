-- Install after item-discussion.sql. Existing unkeyed submission functions remain callable.
CREATE TABLE IF NOT EXISTS moc_private.public_submission_receipts (
  workspace_id uuid NOT NULL REFERENCES public.workspaces(id) ON DELETE CASCADE,
  kind text NOT NULL CHECK (kind IN ('request', 'booking', 'venue')),
  submission_id uuid NOT NULL,
  request_id uuid REFERENCES public.requests(id) ON DELETE SET NULL,
  booking_id uuid REFERENCES public.bookings(id) ON DELETE SET NULL,
  venue_booking_id uuid REFERENCES public.venue_bookings(id) ON DELETE SET NULL,
  payload_hash bytea NOT NULL,
  receipt jsonb NOT NULL,
  PRIMARY KEY (workspace_id, kind, submission_id)
);
CREATE INDEX IF NOT EXISTS public_submission_receipts_request_idx
  ON moc_private.public_submission_receipts (request_id) WHERE request_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS public_submission_receipts_booking_idx
  ON moc_private.public_submission_receipts (booking_id) WHERE booking_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS public_submission_receipts_venue_idx
  ON moc_private.public_submission_receipts (venue_booking_id) WHERE venue_booking_id IS NOT NULL;
REVOKE ALL ON moc_private.public_submission_receipts FROM PUBLIC, moc_app, moc_public, moc_worker;

CREATE OR REPLACE FUNCTION public.public_submit_once(
  p_workspace_id uuid, p_kind text, p_submission_id uuid, p_data jsonb
) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog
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
        ARRAY(SELECT jsonb_array_elements_text(p_data->'requestedEquipment')), p_data->>'otherEquipment');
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

REVOKE ALL ON FUNCTION public.public_submit_once(uuid,text,uuid,jsonb) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.public_submit_once(uuid,text,uuid,jsonb) TO moc_public;
