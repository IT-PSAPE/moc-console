import { randomUUID } from 'node:crypto'
import { Pool } from 'pg'
import { afterAll, beforeAll, describe, expect, test } from 'vitest'
import { withActor } from '@moc/backend/database'
import { createPlatformHandler } from '../../../../../apps/api/server/platform/handler'
import { platformFailure } from '../../../../../apps/api/server/platform/errors'
import { handlePublicSubmission } from '../../../../../apps/api/server/public-submissions/handler'
import { getPublicSubmissionStore } from '../../../../../apps/api/server/public-submissions/store'
import type { ApiResponse } from '../../../../../apps/api/server/http'
import { operations } from '../../../../../apps/api/server/platform/public'
import type { PublicRequestInput, PublicSubmissionCreated, PublicBookingInput, PublicBookingCreated, PublicVenueBookingInput, PublicVenueBookingCreated } from '../../../../../packages/sdk/src/public-submissions'

const databaseUrl = process.env.MOC_TEST_DATABASE_URL
const target = databaseUrl ? new URL(databaseUrl) : null
const host = target?.searchParams.get('host') ?? target?.hostname
const local = host?.startsWith('/') || ['localhost', '127.0.0.1', '[::1]'].includes(host ?? '')
const suite = databaseUrl && local ? describe : describe.skip
const pool = databaseUrl && local ? new Pool({ connectionString: databaseUrl }) : null
const workspaceId = randomUUID()
const otherWorkspaceId = randomUUID()
const venueId = randomUUID()
const data: PublicRequestInput = {
  title: 'Idempotent public request', category: 'video_production', dueDate: '2030-10-12T10:00:00.000Z',
  requestedBy: 'Requester', who: 'Media team', what: 'Record service', whenText: 'Sunday',
  whereText: 'Main hall', why: 'Archive', how: 'Use cameras', flow: null,
}

async function submit(submissionId: string, values: PublicRequestInput = data, workspace = workspaceId): Promise<PublicSubmissionCreated> {
  return withActor({ role: 'moc_public', userId: null, workspaceId: workspace }, async db =>
    operations.submitRequest.run({ db, workspaceId: workspace, userId: '' }, {
      workspaceId: workspace, submissionId, data: values,
    }) as Promise<PublicSubmissionCreated>)
}

async function submitBooking(submissionId: string, values: PublicBookingInput): Promise<PublicBookingCreated> {
  return withActor({ role: 'moc_public', userId: null, workspaceId }, async db =>
    operations.submitBooking.run({ db, workspaceId, userId: '' }, {
      workspaceId, submissionId, data: values,
    }) as Promise<PublicBookingCreated>)
}

async function submitVenue(submissionId: string, values: PublicVenueBookingInput): Promise<PublicVenueBookingCreated> {
  return withActor({ role: 'moc_public', userId: null, workspaceId }, async db =>
    operations.submitVenueBooking.run({ db, workspaceId, userId: '' }, {
      workspaceId, submissionId, data: values,
    }) as Promise<PublicVenueBookingCreated>)
}

function captureResponse() {
  let status = 0
  let body: unknown = null
  const response: ApiResponse = {
    status(code) { status = code; return response },
    json(value) { body = value },
    setHeader() {},
  }
  return { response, get status() { return status }, get body() { return body } }
}

suite('Public durable submission receipts', () => {
  beforeAll(async () => {
    if (!pool) return
    process.env.DATABASE_URL = databaseUrl
    for (const id of [workspaceId, otherWorkspaceId]) {
      await pool.query('INSERT INTO public.workspaces (id,name,slug) VALUES ($1,$2,$3)', [id, `Public request ${id}`, `request-test-${id}`])
    }
    await pool.query("INSERT INTO public.venues (id, workspace_id, name) VALUES ($1,$2,'Receipt test venue')", [venueId, workspaceId])
  })
  afterAll(async () => {
    await pool?.query('DELETE FROM public.workspaces WHERE id=ANY($1::uuid[])', [[workspaceId, otherWorkspaceId]])
    await pool?.end()
  })

  test('returns the workspace calendar zone before any availability day is selected', async () => {
    await pool!.query("INSERT INTO public.notification_settings(workspace_id, timezone) VALUES ($1,'America/New_York') ON CONFLICT (workspace_id) DO UPDATE SET timezone=EXCLUDED.timezone", [workspaceId])
    const catalog = await withActor({ role: 'moc_public', userId: null, workspaceId }, async db =>
      operations.getVenueCatalog.run({ db, workspaceId, userId: '' }, { workspaceId }))
    expect(catalog).toMatchObject({ timeZone: 'America/New_York', venues: [{ id: venueId }] })
  })

  test('keeps the chosen repeated wall time through venue creation, recurrence, tracking edits and receipt replay', async () => {
    const foldVenue = randomUUID()
    const foldEvent = randomUUID()
    await pool!.query("INSERT INTO public.notification_settings(workspace_id, timezone) VALUES ($1,'Pacific/Easter') ON CONFLICT (workspace_id) DO UPDATE SET timezone=EXCLUDED.timezone", [workspaceId])
    try {
      await pool!.query("INSERT INTO public.venues (id, workspace_id, name) VALUES ($1,$2,'Fold venue')", [foldVenue, workspaceId])
      await pool!.query("INSERT INTO public.venue_events (id, workspace_id, name) VALUES ($1,$2,'Fold event')", [foldEvent, workspaceId])
      const fold = await pool!.query<{ day: string; starts: string[] }>(`
        WITH april AS (SELECT make_date(extract(year FROM current_date)::int + 1, 4, 1) AS first),
        candidates AS (SELECT first + ((13 - extract(dow FROM first)::int) % 7) + offset_day AS day FROM april CROSS JOIN (VALUES (0), (7)) offsets(offset_day))
        SELECT day::text, array_agg(slot_start::text ORDER BY slot_start) AS starts
        FROM candidates
        CROSS JOIN LATERAL public.venue_slot_grid($1, day)
        GROUP BY day, slot_start AT TIME ZONE 'Pacific/Easter'
        HAVING count(*) = 2
        ORDER BY day, min(slot_start)
        LIMIT 1
      `, [workspaceId])
      const { day, starts: [earlier] } = fold.rows[0]
      const next = await pool!.query<{ slot: string }>(`
        SELECT (($1::date + 1 + ($2::timestamptz AT TIME ZONE 'Pacific/Easter')::time) AT TIME ZONE 'Pacific/Easter')::text AS slot
      `, [day, earlier])
      const values: PublicVenueBookingInput = {
        venueId: foldVenue, requestedBy: 'Early occurrence', slotStarts: [earlier], eventId: foldEvent, eventOther: null,
        recurrence: { custom: true, frequency: 'day', interval: 1, weekdays: [], end: { type: 'count', count: 2 } },
      }
      const attempt = randomUUID()
      const created = await submitVenue(attempt, values)
      const stored = await pool!.query<{ starts: string[] }>(`
        SELECT array_agg(slot_start::text ORDER BY occurrence_index) AS starts
        FROM public.venue_booking_slots WHERE venue_booking_id = $1
      `, [created.id])
      expect(new Date(created.startsAt).getTime()).toBe(Date.parse(earlier))
      expect(new Date(created.endsAt).getTime()).toBe(Date.parse(earlier) + 30 * 60_000)
      expect(stored.rows[0].starts.map(Date.parse)).toEqual([Date.parse(earlier), Date.parse(next.rows[0].slot)])

      const conflict = await submitVenue(randomUUID(), { ...values, recurrence: null }).catch(platformFailure)
      expect(conflict).toMatchObject({ status: 409, code: 'venue_slot_conflict' })

      const store = getPublicSubmissionStore()
      const saved = await store.lookup(created.trackingCode)
      expect(saved).not.toBeNull()
      const { submission: updated } = await store.update(created.trackingCode, 'venue_booking', saved!.updatedAt, {
        ...values, requestedBy: 'Edited requester', slotStarts: [new Date(earlier).toISOString()],
      })
      expect(updated).toMatchObject({ type: 'venue_booking', requestedBy: 'Edited requester' })
      expect(Date.parse(String(updated.startsAt))).toBe(Date.parse(earlier))

      await pool!.query('UPDATE public.venue_events SET active = false WHERE id = $1', [foldEvent])
      await expect(submitVenue(attempt, values)).resolves.toMatchObject({ id: created.id, trackingCode: created.trackingCode, detailsChanged: false })
      expect(await submitVenue(randomUUID(), values).catch(platformFailure)).toMatchObject({ status: 409, code: 'venue_event_unavailable' })
      await pool!.query('UPDATE public.venues SET active = false WHERE id = $1', [foldVenue])
      expect(await submitVenue(randomUUID(), { ...values, eventId: null, eventOther: 'Workshop' }).catch(platformFailure))
        .toMatchObject({ status: 409, code: 'venue_unavailable' })
    } finally {
      await pool!.query('DELETE FROM public.venue_bookings WHERE venue_id = $1', [foldVenue])
      await pool!.query("UPDATE public.notification_settings SET timezone = 'America/New_York' WHERE workspace_id = $1", [workspaceId])
    }
  }, 45_000)

  test('accepts maximum Unicode request text through the actual public command handler and receipt RPC', async () => {
    const values = { ...data, title: '😀'.repeat(120), requestedBy: '😀'.repeat(200), flow: '😀'.repeat(10000) }
    for (const field of ['who', 'what', 'whenText', 'whereText', 'why', 'how'] as const) values[field] = '😀'.repeat(4000)
    const handler = createPlatformHandler({ publicSubmissions: operations }, {
      isAllowedOrigin: () => true,
      authenticate: async () => { throw new Error('Public operation must not authenticate') },
      authorize: async () => { throw new Error('Public operation must not authorize') },
      withActor,
    })
    const body = { operation: 'submitRequest', input: { workspaceId, submissionId: randomUUID(), data: values } }
    const captured = captureResponse()
    await handler({ method: 'POST', query: { capability: 'publicSubmissions' }, headers: { 'content-length': String(JSON.stringify(body).replace(/[\uD800-\uDFFF]/g, '\\u0000').length) }, body }, captured.response)
    expect(captured.status, JSON.stringify(captured.body)).toBe(200)
    expect(captured.body).toMatchObject({ title: values.title, detailsChanged: false })
    const invalid = captureResponse()
    await handler({ method: 'POST', query: { capability: 'publicSubmissions' }, headers: {}, body: { ...body, input: { ...body.input, submissionId: randomUUID(), data: { ...values, title: '😀'.repeat(121) } } } }, invalid.response)
    expect(invalid.status, JSON.stringify(invalid.body)).toBe(400)
  })

  test('keeps rejected future venue bookings closed to actual tracking deletes', async () => {
    const slots = await pool!.query<{ slot_start: string }>('SELECT slot_start::text FROM public.venue_slot_grid($1, current_date + 30) ORDER BY slot_start LIMIT 1', [workspaceId])
    const created = await submitVenue(randomUUID(), { venueId, requestedBy: 'Requester', slotStarts: [slots.rows[0].slot_start], eventId: null, eventOther: 'Rejected workshop', recurrence: null })
    const row = await pool!.query<{ updated_at: string }>("UPDATE public.venue_bookings SET status='rejected',rejected_at=now() WHERE id=$1 RETURNING updated_at::text", [created.id])
    process.env.ALLOWED_ORIGINS = 'https://request.psape.co.za'
    const captured = captureResponse()
    await handlePublicSubmission({ method: 'DELETE', headers: { origin: 'https://request.psape.co.za' }, body: { trackingCode: created.trackingCode, type: 'venue_booking', updatedAt: new Date(row.rows[0].updated_at).toISOString() } }, captured.response, {
      store: getPublicSubmissionStore(),
      limit: async (_request, policy) => ({ allowed: true, degraded: false, limit: policy.limit, remaining: policy.limit - 1, retryAfterSeconds: null }),
      processOutbox: async () => ({ attempted: 0 }),
    })
    expect(captured.status).toBe(409)
    expect(captured.body).toEqual({ error: 'This submission can no longer be changed.', code: 'locked' })
    const retained = await pool!.query('SELECT status::text FROM public.venue_bookings WHERE id=$1', [created.id])
    expect(retained.rows).toEqual([{ status: 'rejected' }])
    const notifications = await pool!.query("SELECT count(*)::int AS count FROM public.notification_outbox WHERE entity_id=$1 AND event_type='venue_booking.requester_deleted'", [created.id])
    expect(notifications.rows[0].count).toBe(0)
  })

  test('serializes simultaneous submissions and returns one receipt after a lost response', async () => {
    const id = randomUUID()
    const [first, second] = await Promise.all([submit(id), submit(id)])
    expect(second).toEqual(first)
    expect(first).toMatchObject({ title: data.title, detailsChanged: false })
    expect(await submit(id)).toEqual(first)
    const records = await pool!.query('SELECT count(*)::int AS count FROM public.requests WHERE id=$1', [first.id])
    const receipts = await pool!.query('SELECT count(*)::int AS count FROM moc_private.public_submission_receipts WHERE workspace_id=$1 AND submission_id=$2', [workspaceId, id])
    expect(records.rows[0].count).toBe(1)
    expect(receipts.rows[0].count).toBe(1)
  })

  test('replaying an edited draft recovers the original saved record and identifies the changed details', async () => {
    const id = randomUUID()
    const first = await submit(id)
    expect(await submit(id, { ...data, title: 'Edited after ambiguous failure' })).toEqual({ ...first, detailsChanged: true })
    const saved = await pool!.query('SELECT title FROM public.requests WHERE id=$1', [first.id])
    expect(saved.rows[0].title).toBe(data.title)
  })

  test('scopes an identical submission key to its own workspace', async () => {
    const id = randomUUID()
    const [first, second] = await Promise.all([submit(id), submit(id, data, otherWorkspaceId)])
    expect(first.id).not.toBe(second.id)
    expect(first.trackingCode).not.toBe(second.trackingCode)
    const stored = await pool!.query('SELECT id, workspace_id FROM public.requests WHERE id=ANY($1::uuid[]) ORDER BY workspace_id', [[first.id, second.id]])
    expect(stored.rows).toHaveLength(2)
    expect(stored.rows).toContainEqual({ id: first.id, workspace_id: workspaceId })
    expect(stored.rows).toContainEqual({ id: second.id, workspace_id: otherWorkspaceId })
  })

  test('an invalid attempt rolls back its receipt and can be corrected using the same key', async () => {
    const id = randomUUID()
    await expect(submit(id, { ...data, category: 'missing-category' })).rejects.toMatchObject({ code: '23514' })
    const receipts = await pool!.query('SELECT count(*)::int AS count FROM moc_private.public_submission_receipts WHERE workspace_id=$1 AND submission_id=$2', [workspaceId, id])
    expect(receipts.rows[0].count).toBe(0)
    await expect(submit(id)).resolves.toMatchObject({ title: data.title })
  })

  test('does not recreate a previously submitted request after deletion', async () => {
    const id = randomUUID()
    const first = await submit(id)
    await pool!.query('DELETE FROM public.requests WHERE id=$1', [first.id])
    await expect(submit(id)).rejects.toThrow('This draft was already submitted and has since been removed.')
    const receipt = await pool!.query('SELECT request_id FROM moc_private.public_submission_receipts WHERE workspace_id=$1 AND submission_id=$2', [workspaceId, id])
    expect(receipt.rows[0].request_id).toBeNull()
  })

  test('keeps the receipt ledger inaccessible to public actors', async () => {
    await expect(withActor({ role: 'moc_public', userId: null, workspaceId }, async db =>
      db.query('SELECT * FROM moc_private.public_submission_receipts'))).rejects.toMatchObject({ code: '42501' })
  })

  test('equipment retries and edited replays return one saved booking with a kind-scoped key', async () => {
    const id = randomUUID()
    const values: PublicBookingInput = {
      title: 'Public kit booking', bookedBy: 'Requester',
      checkedOutAt: new Date(Date.now() + 86_400_000).toISOString(),
      expectedReturnAt: new Date(Date.now() + 90_000_000).toISOString(),
      requestedEquipment: ['Camera', 'Tripod'], otherEquipment: 'Cables',
    }
    const [first, retry] = await Promise.all([submitBooking(id, values), submitBooking(id, { ...values, equipmentIds: [] })])
    expect(retry).toEqual(first)
    expect(await submitBooking(id, { ...values, title: 'Edited kit' })).toEqual({ ...first, detailsChanged: true })
    const stored = await pool!.query("SELECT count(*)::int AS count FROM public.bookings WHERE workspace_id=$1 AND title=$2", [workspaceId, values.title])
    expect(stored.rows[0].count).toBe(1)
    const request = await submit(id)
    expect(request.id).not.toBe(first.bookingId)
    expect(request.trackingCode).not.toBe(first.trackingCode)
    await pool!.query('DELETE FROM public.bookings WHERE id=$1', [first.bookingId])
    await expect(submitBooking(id, values)).rejects.toThrow('This draft was already submitted and has since been removed.')
    expect(await submit(id)).toEqual(request)
  })

  test('requires equipment intent before creating a fresh booking receipt', async () => {
    const submissionId = randomUUID()
    const values: PublicBookingInput = {
      title: 'Booking without equipment intent', bookedBy: 'Requester',
      checkedOutAt: new Date(Date.now() + 86_400_000).toISOString(),
      expectedReturnAt: new Date(Date.now() + 90_000_000).toISOString(),
      requestedEquipment: [], otherEquipment: ' \t ',
    }
    await expect(submitBooking(submissionId, values)).rejects.toMatchObject({ code: '23514' })
    const corrected = await submitBooking(submissionId, { ...values, otherEquipment: 'Two lecterns' })
    expect(corrected).toMatchObject({ title: values.title, detailsChanged: false })
  })

  test('concurrent recurring venue retries preserve the original receipt and reserve each occurrence once', async () => {
    const id = randomUUID()
    const slots = await pool!.query<{ slot_start: string }>('SELECT slot_start::text FROM public.venue_slot_grid($1, current_date + 7) ORDER BY slot_start LIMIT 1', [workspaceId])
    const values: PublicVenueBookingInput = {
      venueId, requestedBy: 'Requester', slotStarts: [slots.rows[0].slot_start],
      eventId: null, eventOther: 'Recurring workshop',
      recurrence: { custom: true, frequency: 'day', interval: 1, weekdays: [], end: { type: 'count', count: 3 } },
    }
    const [first, retry] = await Promise.all([submitVenue(id, values), submitVenue(id, values)])
    expect(retry).toEqual(first)
    expect(first).toMatchObject({ title: values.eventOther, detailsChanged: false })
    expect(Date.parse(first.startsAt)).toBe(Date.parse(values.slotStarts[0]))
    expect(Date.parse(first.endsAt) - Date.parse(first.startsAt)).toBe(30 * 60_000)
    expect(await submitVenue(id, { ...values, eventOther: 'Edited workshop' })).toEqual({ ...first, detailsChanged: true })
    const stored = await pool!.query('SELECT count(*)::int AS count, count(DISTINCT occurrence_index)::int AS occurrences FROM public.venue_booking_slots WHERE venue_booking_id=$1', [first.id])
    expect(stored.rows[0]).toEqual({ count: 3, occurrences: 3 })
    const booking = await pool!.query('SELECT count(*)::int AS count FROM public.venue_bookings WHERE workspace_id=$1 AND title=$2', [workspaceId, values.eventOther])
    expect(booking.rows[0].count).toBe(1)
    await pool!.query('DELETE FROM public.venue_bookings WHERE id=$1', [first.id])
    await expect(submitVenue(id, values)).rejects.toThrow('This draft was already submitted and has since been removed.')
  })
})
