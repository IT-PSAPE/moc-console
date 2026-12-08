-- Apply transactionally before deploying the event-based scheduling UI.
SET LOCAL lock_timeout = '5s';
SELECT pg_catalog.pg_advisory_xact_lock(443780912, 1);

DO $guard$
BEGIN
 IF NOT EXISTS (SELECT FROM moc_migrations.applied WHERE version='202612060002') THEN
  RAISE EXCEPTION 'Supabase platform migration 202612060002 is required';
 END IF;
END;
$guard$;

ALTER TABLE public.scheduled_message_schedules
 ADD COLUMN IF NOT EXISTS event_starts_at timestamptz;
ALTER TABLE public.scheduled_message_occurrences
 ADD COLUMN IF NOT EXISTS event_on_override timestamptz;

CREATE OR REPLACE FUNCTION public.create_scheduled_schedule(p_actor uuid,p_workspace uuid,p_data jsonb) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path='public','moc_private','pg_temp' AS $$
DECLARE
 v_id uuid; v_type text:=p_data->>'messageType'; v_body text:=p_data->>'body'; v_groups jsonb:=coalesce(p_data->'attendanceGroups','[]'::jsonb);
 v_attendees uuid[]; v_zone text:=public.workspace_timezone(p_workspace); v_thread bigint; v_send timestamptz; v_local timestamp; v_now boolean:=coalesce((p_data->>'sendNow')::boolean,false);
 v_frequency text; v_until date; v_follow integer; v_event timestamptz; v_key uuid:=nullif(p_data->>'idempotencyKey','')::uuid;
 saved moc_private.scheduled_creation_receipts; v_hash bytea:=sha256(convert_to((p_data-'idempotencyKey')::text,'UTF8'));
BEGIN
 IF NOT moc_private.scheduled_actor_context_matches(p_actor) THEN RAISE EXCEPTION 'Actor does not match authenticated context'; END IF;
 IF NOT moc_private.scheduled_actor_can(p_actor,p_workspace) THEN RAISE EXCEPTION 'Not authorised'; END IF;
 IF v_key IS NOT NULL THEN
  PERFORM pg_advisory_xact_lock(hashtextextended('scheduled-create:'||p_workspace||':'||v_key,0));
  SELECT * INTO saved FROM moc_private.scheduled_creation_receipts WHERE workspace_id=p_workspace AND idempotency_key=v_key;
  IF FOUND THEN
   IF saved.actor_id<>p_actor THEN RAISE EXCEPTION 'Creation attempt belongs to another member'; END IF;
   IF saved.payload_hash<>v_hash THEN RAISE EXCEPTION 'This creation attempt already has different details; reopen the confirmed message before creating another'; END IF;
   RETURN saved.schedule_id;
  END IF;
 END IF;
 IF EXISTS(SELECT 1 FROM jsonb_object_keys(p_data) AS keys(key) WHERE key NOT IN
  ('idempotencyKey','messageType','body','attendeeIds','attendanceGroups','groupChatId','threadId','sendNow','startsOn','eventOn','frequency','untilOn','followUpMinutes')) THEN
  RAISE EXCEPTION 'Unsupported scheduled-message input';
 END IF;
 IF p_data ?| ARRAY['templateId','fields','title','instructions','source','expiresAt','expiryHours','timezone','autoSend','requireArrival'] THEN RAISE EXCEPTION 'Removed scheduled-message fields are not accepted'; END IF;
 IF v_type NOT IN ('announcement','attendance') THEN RAISE EXCEPTION 'Invalid message type'; END IF;
 PERFORM moc_private.scheduled_validate_body(v_type,v_body);
 PERFORM moc_private.scheduled_validate_groups(v_type,v_groups);
 v_follow:=nullif(p_data->>'followUpMinutes','')::integer;
 IF v_type='attendance' AND (v_follow IS NULL OR v_follow NOT BETWEEN 1 AND 525600) THEN RAISE EXCEPTION 'Attendance follow-up offset must be 1 to 525600 minutes'; END IF;
 IF v_type='announcement' AND v_follow IS NOT NULL THEN RAISE EXCEPTION 'Announcements do not have attendance follow-ups'; END IF;
 SELECT coalesce(array_agg(value::uuid ORDER BY ordinality),'{}') INTO v_attendees
 FROM jsonb_array_elements_text(coalesce(p_data->'attendeeIds','[]'::jsonb)) WITH ORDINALITY AS input(value,ordinality);
 IF cardinality(v_attendees)<>cardinality(ARRAY(SELECT DISTINCT unnest(v_attendees))) THEN RAISE EXCEPTION 'Attendees cannot be duplicated'; END IF;
 IF v_type='attendance' AND cardinality(v_attendees)=0 THEN RAISE EXCEPTION 'Select at least one attendee'; END IF;
 IF EXISTS(SELECT 1 FROM unnest(v_attendees) attendee WHERE NOT EXISTS(SELECT 1 FROM public.workspace_users w WHERE w.workspace_id=p_workspace AND w.user_id=attendee)) THEN RAISE EXCEPTION 'Every attendee must be a current workspace member'; END IF;
 PERFORM moc_private.scheduled_validate_initial_render(v_type,v_body,v_groups,v_attendees);
 PERFORM moc_private.scheduled_validate_destination(p_workspace,p_data->>'groupChatId',nullif(p_data->>'threadId','')::bigint);
 IF p_data ? 'threadId' THEN v_thread:=nullif(p_data->>'threadId','')::bigint; END IF;
 IF v_now THEN
  IF p_data ?| ARRAY['startsOn','eventOn','frequency','untilOn'] THEN RAISE EXCEPTION 'Send-now payload cannot include schedule fields'; END IF;
  v_send:=clock_timestamp(); v_local:=v_send AT TIME ZONE v_zone; v_frequency:='once'; v_until:=v_local::date;
 ELSE
  IF p_data ? 'sendNow' THEN RAISE EXCEPTION 'Scheduled payload must omit sendNow'; END IF;
  IF NOT (p_data ? 'frequency') OR NOT (p_data ?| ARRAY['startsOn','eventOn']) THEN
   RAISE EXCEPTION 'Scheduled payload requires a date and frequency';
  END IF;
  v_frequency:=p_data->>'frequency';
  IF v_frequency NOT IN ('once','daily','weekly','monthly') THEN RAISE EXCEPTION 'Invalid recurrence frequency'; END IF;
  IF p_data ? 'untilOn' THEN v_until:=(p_data->>'untilOn')::date; END IF;
  IF p_data ? 'eventOn' THEN
   IF v_type<>'attendance' OR p_data ? 'startsOn' OR coalesce(p_data->>'eventOn','') !~ '(Z|[+-][0-9]{2}:[0-9]{2})$' THEN
    RAISE EXCEPTION 'An event time with a timezone offset applies only to scheduled Attendance';
   END IF;
   v_event:=(p_data->>'eventOn')::timestamptz;
   IF NOT isfinite(v_event) OR v_event-make_interval(mins=>v_follow)<=clock_timestamp() THEN
    RAISE EXCEPTION 'Choose a later event time or shorten the Pre-attendance lead time';
   END IF;
   v_send:=v_event;
  ELSIF p_data->>'startsOn' ~ '(Z|[+-][0-9]{2}:[0-9]{2})$' THEN
   v_send:=(p_data->>'startsOn')::timestamptz;
  ELSE
   v_local:=(p_data->>'startsOn')::timestamp; v_send:=v_local AT TIME ZONE v_zone;
  END IF;
  v_local:=v_send AT TIME ZONE v_zone;
  IF v_send IS NULL OR v_send<=clock_timestamp()-interval '30 days' THEN RAISE EXCEPTION 'Start time must be within the recent scheduling window'; END IF;
  IF v_until IS NOT NULL AND v_until<v_local::date THEN RAISE EXCEPTION 'Last date must be on or after the first date'; END IF;
 END IF;
 INSERT INTO public.scheduled_message_schedules(workspace_id,attendee_ids,group_chat_id,thread_id,starts_on,send_time,until_on,timezone,frequency,enabled,body,message_type,attendance_groups,follow_up_minutes,event_starts_at)
 VALUES(p_workspace,v_attendees,p_data->>'groupChatId',v_thread,v_local::date,v_local::time,v_until,v_zone,v_frequency,true,v_body,v_type,v_groups,v_follow,v_event)
 RETURNING id INTO v_id;
 PERFORM public.materialize_scheduled_messages(v_id);
 IF v_now THEN
  PERFORM public.request_scheduled_send(p_actor,(SELECT id FROM public.scheduled_message_occurrences WHERE schedule_id=v_id AND post_role='primary' ORDER BY occurrence_on LIMIT 1));
 END IF;
 IF v_key IS NOT NULL THEN
  INSERT INTO moc_private.scheduled_creation_receipts(workspace_id,idempotency_key,actor_id,payload_hash,schedule_id)
  VALUES(p_workspace,v_key,p_actor,v_hash,v_id);
 END IF;
 RETURN v_id;
END $$;

CREATE OR REPLACE FUNCTION public.materialize_scheduled_messages(p_schedule uuid DEFAULT NULL) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path='public','moc_private','pg_temp' AS $$
DECLARE s public.scheduled_message_schedules; d date; today date; first_day date; last_day date; lead interval; dt timestamptz; body_value text; group_value jsonb; follow_value integer; legacy jsonb; fields_value jsonb; expiry_hours numeric; c record; primary_id uuid;
BEGIN
 FOR s IN SELECT * FROM public.scheduled_message_schedules WHERE enabled AND (p_schedule IS NULL OR id=p_schedule) LOOP
  today:=(clock_timestamp() AT TIME ZONE s.timezone)::date;
  legacy:=CASE WHEN s.legacy_source_active THEN moc_private.scheduled_legacy_source(s.id) ELSE NULL END;
  lead:=make_interval(mins=>CASE WHEN s.event_starts_at IS NULL THEN 0 ELSE s.follow_up_minutes END);
  first_day:=((((today-30)::timestamp AT TIME ZONE s.timezone)+lead) AT TIME ZONE s.timezone)::date;
  last_day:=((((today+32)::timestamp AT TIME ZONE s.timezone)+lead) AT TIME ZONE s.timezone)::date;
  FOR d IN
   SELECT candidate::date FROM generate_series(greatest(s.starts_on,first_day)::timestamp,least(coalesce(s.until_on,last_day),last_day)::timestamp,interval '1 day') candidate
   WHERE s.frequency<>'once'
   UNION ALL
   SELECT s.starts_on WHERE s.frequency='once' OR (p_schedule IS NOT NULL AND s.event_starts_at IS NOT NULL AND s.starts_on>last_day)
   ORDER BY 1
  LOOP
   IF s.frequency='weekly' AND extract(isodow FROM d)<>extract(isodow FROM s.starts_on) THEN CONTINUE; END IF;
   IF s.frequency='weekdays' AND extract(isodow FROM d)>5 THEN CONTINUE; END IF;
   IF s.frequency='monthly' AND extract(day FROM d)<>extract(day FROM s.starts_on) THEN CONTINUE; END IF;
   dt:=(d+s.send_time) AT TIME ZONE s.timezone;
   IF s.event_starts_at IS NOT NULL AND d=s.starts_on THEN dt:=s.event_starts_at; END IF;
   dt:=dt-lead;
   body_value:=s.body; group_value:=s.attendance_groups; follow_value:=s.follow_up_minutes;
   IF legacy IS NOT NULL THEN
    fields_value:=coalesce(legacy->'fields','{}'::jsonb); expiry_hours:=coalesce((legacy->>'expiry_hours')::numeric,72);
    body_value:=legacy->>'body';
   END IF;
   FOR c IN SELECT DISTINCT ON(field) field,value FROM public.scheduled_message_series_changes WHERE schedule_id=s.id AND effective_on<=d ORDER BY field,effective_on DESC,id DESC LOOP
    IF c.field='attendanceGroups' THEN group_value:=c.value::jsonb;
    ELSIF c.field='followUpMinutes' THEN follow_value:=c.value::integer;
    ELSIF c.field='body' THEN body_value:=c.value;
    ELSIF c.field IN ('title','instructions') THEN fields_value:=jsonb_set(coalesce(fields_value,'{}'::jsonb),ARRAY[c.field],to_jsonb(c.value),true);
    ELSIF c.field='expiryHours' THEN expiry_hours:=c.value::numeric;
    END IF;
   END LOOP;
   IF legacy IS NOT NULL AND NOT EXISTS(SELECT 1 FROM public.scheduled_message_series_changes x WHERE x.schedule_id=s.id AND x.field='body' AND x.effective_on<=d)
     AND dt+make_interval(secs=>round(expiry_hours*3600)::double precision)<=clock_timestamp() THEN CONTINUE; END IF;
   IF legacy IS NOT NULL AND NOT EXISTS(SELECT 1 FROM public.scheduled_message_series_changes x WHERE x.schedule_id=s.id AND x.field='body' AND x.effective_on<=d) THEN
    body_value:=moc_private.render_legacy_scheduled_body(body_value,fields_value,dt+make_interval(secs=>round(expiry_hours*3600)::double precision),s.timezone);
   END IF;
   INSERT INTO public.scheduled_message_occurrences(workspace_id,schedule_id,attendee_ids,occurrence_on,send_on,body,message_type,state,attendance_groups)
   VALUES(s.workspace_id,s.id,s.attendee_ids,d,dt,body_value,s.message_type,'scheduled',group_value)
   ON CONFLICT(schedule_id,occurrence_on) WHERE post_role='primary' DO NOTHING;
   SELECT id INTO primary_id FROM public.scheduled_message_occurrences WHERE schedule_id=s.id AND occurrence_on=d AND post_role='primary';
   SELECT coalesce(p.follow_up_minutes_override,CASE WHEN linked_follow_up.state<>'scheduled' THEN p.follow_up_minutes END,follow_value)
    INTO follow_value FROM public.scheduled_message_occurrences p
    LEFT JOIN public.scheduled_message_occurrences linked_follow_up ON linked_follow_up.parent_occurrence_id=p.id AND linked_follow_up.post_role='follow_up' WHERE p.id=primary_id;
   UPDATE public.scheduled_message_occurrences SET follow_up_minutes=follow_value
    WHERE id=primary_id AND follow_up_minutes IS DISTINCT FROM follow_value;
   IF follow_value IS NOT NULL AND s.message_type='attendance' THEN
    INSERT INTO public.scheduled_message_occurrences AS existing(workspace_id,schedule_id,attendee_ids,occurrence_on,send_on,body,message_type,state,attendance_groups,post_role,parent_occurrence_id,roster_frozen)
    SELECT s.workspace_id,s.id,'{}'::uuid[],d,primary_row.send_on+make_interval(mins=>follow_value),primary_row.body,'attendance','scheduled',primary_row.attendance_groups,'follow_up',primary_row.id,true
    FROM public.scheduled_message_occurrences primary_row WHERE primary_row.id=primary_id
    ON CONFLICT(parent_occurrence_id) WHERE post_role='follow_up' DO UPDATE SET
     revision=CASE WHEN existing.state='scheduled' AND existing.send_on IS DISTINCT FROM coalesce(existing.event_on_override,excluded.send_on) THEN existing.revision+1 ELSE existing.revision END,
     send_on=CASE WHEN existing.state='scheduled' THEN coalesce(existing.event_on_override,excluded.send_on) ELSE existing.send_on END,
     body=CASE WHEN existing.state='scheduled' THEN excluded.body ELSE existing.body END,
     attendance_groups=CASE WHEN existing.state='scheduled' THEN excluded.attendance_groups ELSE existing.attendance_groups END;
   END IF;
  END LOOP;
 END LOOP;
END $$;

CREATE OR REPLACE FUNCTION public.change_scheduled_occurrence(p_actor uuid,p_id uuid,p_revision integer,p_field text,p_value text,p_scope text DEFAULT 'occurrence') RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path='public','moc_private','pg_temp' AS $$
DECLARE o public.scheduled_message_occurrences; root_row public.scheduled_message_occurrences; s public.scheduled_message_schedules; target record; groups jsonb; minutes_value integer; delta interval; primary_id uuid; child public.scheduled_message_occurrences; event_time timestamptz; pre_time timestamptz;
BEGIN
 SELECT * INTO STRICT o FROM public.scheduled_message_occurrences WHERE id=p_id;
 IF NOT moc_private.scheduled_actor_context_matches(p_actor) THEN RAISE EXCEPTION 'Actor does not match authenticated context'; END IF;
 IF NOT moc_private.scheduled_actor_can(p_actor,o.workspace_id) THEN RAISE EXCEPTION 'Not authorised'; END IF;
 primary_id:=CASE WHEN o.post_role='follow_up' THEN o.parent_occurrence_id ELSE o.id END;
 SELECT * INTO STRICT root_row FROM public.scheduled_message_occurrences WHERE id=primary_id FOR UPDATE;
 SELECT * INTO STRICT s FROM public.scheduled_message_schedules WHERE id=root_row.schedule_id FOR UPDATE;
 IF o.id=primary_id THEN o:=root_row;
 ELSE SELECT * INTO STRICT o FROM public.scheduled_message_occurrences WHERE id=p_id FOR UPDATE;
 END IF;
 IF o.legacy_closed OR o.state IN ('unknown','cancelled','sending') THEN RAISE EXCEPTION 'Message is no longer editable'; END IF;
 IF o.revision<>p_revision THEN RAISE EXCEPTION 'Message changed; reopen it before applying'; END IF;
 IF p_scope NOT IN ('occurrence','future','series') OR (s.frequency='once' AND p_scope<>'occurrence') THEN RAISE EXCEPTION 'Invalid edit scope'; END IF;
 IF p_field IN ('eventOn','sendOn') THEN
  SELECT * INTO child FROM public.scheduled_message_occurrences
   WHERE parent_occurrence_id=root_row.id AND post_role='follow_up' FOR UPDATE;
  IF EXISTS (
   SELECT FROM public.notification_deliveries delivery
   JOIN public.scheduled_message_occurrences occurrence ON occurrence.id=delivery.scheduled_occurrence_id
   WHERE occurrence.id IN (root_row.id,child.id) AND occurrence.state='scheduled'
    AND delivery.scheduled_operation='send' AND delivery.status='failed'
  ) THEN
   RAISE EXCEPTION 'This message has a failed delivery. Check the message status before rescheduling';
  END IF;
 END IF;
 IF p_field='eventOn' THEN
  IF o.message_type<>'attendance' OR o.state<>'scheduled' OR p_scope<>'occurrence' THEN RAISE EXCEPTION 'Only a pending Attendance event can be moved'; END IF;
  IF child.id IS NULL THEN RAISE EXCEPTION 'There is no Attendance follow-up to reschedule'; END IF;
  IF child.state<>'scheduled' OR child.legacy_closed OR root_row.legacy_closed
    OR NOT (root_row.state='scheduled' OR (root_row.state='sent' AND root_row.telegram_message_id IS NOT NULL)) THEN
   RAISE EXCEPTION 'Wait for any delivery in progress to finish before moving Attendance';
  END IF;
  IF p_value IS NULL OR p_value !~ '(Z|[+-][0-9]{2}:[0-9]{2})$' THEN RAISE EXCEPTION 'Include a timezone offset for the event time'; END IF;
  event_time:=p_value::timestamptz;
  IF NOT isfinite(event_time) OR event_time<=clock_timestamp() THEN RAISE EXCEPTION 'Choose a future event date and time'; END IF;
  IF root_row.state='scheduled' THEN
   pre_time:=event_time-(child.send_on-root_row.send_on);
   IF pre_time<=clock_timestamp() THEN RAISE EXCEPTION 'Choose an event time that keeps Pre-attendance in the future'; END IF;
   UPDATE public.scheduled_message_occurrences SET send_on=pre_time,revision=revision+1 WHERE id=root_row.id AND send_on IS DISTINCT FROM pre_time;
  END IF;
  UPDATE public.scheduled_message_occurrences SET send_on=event_time,event_on_override=event_time,
   revision=revision+1 WHERE id=child.id AND send_on IS DISTINCT FROM event_time;
  UPDATE public.notification_deliveries delivery SET next_attempt_at=occurrence.send_on
   FROM public.scheduled_message_occurrences occurrence
   WHERE occurrence.id IN (root_row.id,child.id) AND occurrence.state='scheduled'
    AND delivery.scheduled_occurrence_id=occurrence.id AND delivery.scheduled_operation='send'
    AND delivery.status='pending' AND (delivery.last_error IS NULL OR delivery.last_error='Message changed; reopen it before sending');
  RETURN;
 END IF;
 IF p_field NOT IN ('body','attendanceGroups','sendOn','followUpMinutes') THEN RAISE EXCEPTION 'Unsupported scheduled-message edit'; END IF;
 IF p_field='sendOn' AND (o.post_role<>'primary' OR o.state<>'scheduled' OR p_scope<>'occurrence') THEN RAISE EXCEPTION 'Only an unsent primary can be moved'; END IF;
 IF p_field='followUpMinutes' AND (o.message_type<>'attendance' OR o.post_role<>'primary' OR s.event_starts_at IS NOT NULL) THEN
  RAISE EXCEPTION 'Use the event date to reschedule event-based Attendance';
 END IF;
 IF p_field='body' THEN PERFORM moc_private.scheduled_validate_body(o.message_type,p_value); END IF;
 IF p_field='attendanceGroups' THEN groups:=p_value::jsonb; PERFORM moc_private.scheduled_validate_groups(o.message_type,groups); END IF;
 IF p_field='followUpMinutes' THEN minutes_value:=p_value::integer; IF minutes_value NOT BETWEEN 1 AND 525600 THEN RAISE EXCEPTION 'Follow-up offset must be 1 to 525600 minutes'; END IF; END IF;
 IF p_field='sendOn' THEN
  event_time:=p_value::timestamptz;
  IF NOT isfinite(event_time) OR event_time<=clock_timestamp() THEN RAISE EXCEPTION 'Choose a future send date and time'; END IF;
  delta:=event_time-o.send_on;
 END IF;
 IF p_scope='series' THEN
  IF p_field='body' THEN UPDATE public.scheduled_message_schedules SET body=p_value,legacy_source_active=false WHERE id=s.id;
  ELSIF p_field='attendanceGroups' THEN UPDATE public.scheduled_message_schedules SET attendance_groups=groups WHERE id=s.id;
  ELSIF p_field='followUpMinutes' THEN UPDATE public.scheduled_message_schedules SET follow_up_minutes=minutes_value WHERE id=s.id;
  END IF;
  DELETE FROM public.scheduled_message_series_changes WHERE schedule_id=s.id AND field=p_field;
 ELSIF p_scope='future' THEN
  DELETE FROM public.scheduled_message_series_changes WHERE schedule_id=s.id AND field=p_field AND effective_on>=o.occurrence_on;
  INSERT INTO public.scheduled_message_series_changes(schedule_id,effective_on,field,value) VALUES(s.id,o.occurrence_on,p_field,p_value);
 END IF;
 FOR target IN SELECT x.id,x.post_role,x.state,x.occurrence_on,x.parent_occurrence_id FROM public.scheduled_message_occurrences x
  WHERE x.schedule_id=s.id AND x.legacy_closed=false AND x.state IN ('scheduled','sent')
   AND (x.post_role='primary' OR x.id=o.id OR x.parent_occurrence_id=primary_id OR p_scope IN ('future','series'))
   AND (x.id=primary_id OR x.id=o.id OR x.parent_occurrence_id=primary_id OR p_scope='series' OR (p_scope='future' AND x.occurrence_on>=o.occurrence_on))
  ORDER BY x.occurrence_on,CASE WHEN x.post_role='primary' THEN 0 ELSE 1 END FOR UPDATE LOOP
  IF p_field='followUpMinutes' AND target.post_role='follow_up' AND target.state='sent' AND p_scope='occurrence' THEN RAISE EXCEPTION 'A sent follow-up cannot be moved'; END IF;
  IF target.post_role='follow_up' AND p_field IN ('sendOn','followUpMinutes') THEN CONTINUE; END IF;
  IF target.post_role='primary' AND o.post_role='follow_up' AND p_field IN ('sendOn','followUpMinutes') THEN CONTINUE; END IF;
  IF p_field='followUpMinutes' AND target.post_role='primary' THEN
   IF EXISTS(SELECT 1 FROM public.scheduled_message_occurrences c WHERE c.parent_occurrence_id=target.id AND c.post_role='follow_up' AND c.state<>'scheduled') THEN
    IF p_scope='occurrence' THEN RAISE EXCEPTION 'A sent or in-progress follow-up cannot be moved'; END IF;
    CONTINUE;
   END IF;
   UPDATE public.scheduled_message_occurrences SET follow_up_minutes_override=CASE WHEN p_scope='occurrence' THEN minutes_value END,follow_up_minutes=minutes_value,revision=revision+1 WHERE id=target.id;
   UPDATE public.scheduled_message_occurrences SET event_on_override=NULL WHERE parent_occurrence_id=target.id AND post_role='follow_up' AND state='scheduled' AND event_on_override IS NOT NULL;
  ELSIF p_field='body' THEN UPDATE public.scheduled_message_occurrences SET body=p_value,revision=revision+1 WHERE id=target.id;
  ELSIF p_field='attendanceGroups' THEN
   IF EXISTS(SELECT 1 FROM public.scheduled_message_responses r WHERE r.occurrence_id=target.id AND r.group_id IS NOT NULL AND NOT EXISTS(SELECT 1 FROM jsonb_array_elements(groups) g WHERE g->>'id'=r.group_id)) THEN RAISE EXCEPTION 'Cannot remove a group already used by a response'; END IF;
   UPDATE public.scheduled_message_occurrences SET attendance_groups=groups,revision=revision+1 WHERE id=target.id;
  ELSIF p_field='sendOn' AND target.id=o.id THEN UPDATE public.scheduled_message_occurrences SET send_on=p_value::timestamptz,revision=revision+1 WHERE id=target.id;
  END IF;
  IF target.state='sent' THEN PERFORM moc_private.queue_scheduled_message(target.id,'edit'); END IF;
 END LOOP;
 IF p_field='sendOn' THEN
  UPDATE public.scheduled_message_occurrences SET send_on=send_on+delta,event_on_override=event_on_override+delta,revision=revision+1
   WHERE parent_occurrence_id=o.id AND post_role='follow_up' AND state='scheduled';
  UPDATE public.notification_deliveries delivery SET next_attempt_at=occurrence.send_on
   FROM public.scheduled_message_occurrences occurrence
   WHERE (occurrence.id=o.id OR occurrence.parent_occurrence_id=o.id) AND occurrence.state='scheduled'
    AND delivery.scheduled_occurrence_id=occurrence.id AND delivery.scheduled_operation='send'
    AND delivery.status='pending' AND (delivery.last_error IS NULL OR delivery.last_error='Message changed; reopen it before sending');
 END IF;
 IF p_field='followUpMinutes' THEN
  IF p_scope='occurrence' THEN
   UPDATE public.scheduled_message_occurrences SET follow_up_minutes_override=minutes_value WHERE id=o.id;
  END IF;
  PERFORM public.materialize_scheduled_messages(s.id);
 END IF;
END $$;

INSERT INTO moc_migrations.applied (version) VALUES ('202612080001') ON CONFLICT DO NOTHING;
