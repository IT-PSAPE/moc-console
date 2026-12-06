import { randomUUID } from 'node:crypto'
import { Pool } from 'pg'
import { afterAll, beforeAll, describe, expect, test } from 'vitest'
import { withActor } from '@moc/backend/database'
import type { VenueBooking } from '@moc/types/venues'
import { operations as portal } from '../../../../../apps/api/server/platform/public'
import { operations as staff } from '../../../../../apps/api/server/platform/venue-bookings'
import { getPublicSubmissionStore } from '../../../../../apps/api/server/public-submissions/store'

const databaseUrl = process.env.MOC_TEST_DATABASE_URL
const target = databaseUrl ? new URL(databaseUrl) : null
const host = target?.searchParams.get('host') ?? target?.hostname
const local = host?.startsWith('/') || ['localhost', '127.0.0.1', '[::1]'].includes(host ?? '')
const pool = databaseUrl && local ? new Pool({ connectionString: databaseUrl }) : null
const suite = pool ? describe : describe.skip
const workspaceId = randomUUID()
const venueId = randomUUID()
const firstStaff = randomUUID()
const secondStaff = randomUUID()

async function runStaff(operation: string, userId: string, input: unknown): Promise<VenueBooking> {
  return withActor({ role: 'moc_app', userId, workspaceId }, async db =>
    staff[operation].run({ db, workspaceId, userId }, input) as Promise<VenueBooking>)
}

async function createBooking(daysAhead: number) {
  const { rows } = await pool!.query<{ slotStarts: string[] }>(`
    SELECT array_agg((day + wall_time) AT TIME ZONE 'Africa/Harare' ORDER BY wall_time)::text[] AS "slotStarts"
    FROM (SELECT current_date + $1::integer AS day) date_choice
    CROSS JOIN (VALUES (time '08:00'), (time '09:00')) choices(wall_time)
  `, [daysAhead])
  const [first, second] = rows[0].slotStarts.map(slot => new Date(slot).toISOString())
  const data = { requestedBy: 'Booking requester', venueId, eventId: null, eventOther: 'Team meeting' }
  const created = await withActor({ role: 'moc_public', userId: null, workspaceId }, async db =>
    portal.submitVenueBooking.run({ db, workspaceId, userId: '' }, {
      workspaceId, submissionId: randomUUID(), data: { ...data, slotStarts: [first], recurrence: null },
    }) as Promise<{ id: string; trackingCode: string }>)
  return { ...created, data, otherSlot: second }
}

suite('Venue decisions bind to the version staff saw', () => {
  beforeAll(async () => {
    process.env.DATABASE_URL = databaseUrl
    await pool!.query('INSERT INTO public.workspaces (id,name,slug) VALUES ($1, $2, $3)', [workspaceId, 'Venue decisions', `venue-${workspaceId}`])
    await pool!.query("INSERT INTO public.venues (id, workspace_id, name) VALUES ($1,$2,'Fixture hall')", [venueId, workspaceId])
    for (const id of [firstStaff, secondStaff]) {
      const email = `venue-${id}@example.test`
      await pool!.query('INSERT INTO moc_auth."user" (id,name,email) VALUES ($1,$2,$3)', [id, 'Venue staff', email])
      await pool!.query('INSERT INTO public.users (id,name,surname,email) VALUES ($1,$2,$3,$4)', [id, 'Venue', 'Staff', email])
      await pool!.query("INSERT INTO public.workspace_users (workspace_id,user_id,role_id) SELECT $1,$2,id FROM public.roles WHERE name='admin'", [workspaceId, id])
    }
  })

  afterAll(async () => {
    await pool?.query('DELETE FROM public.workspaces WHERE id=$1', [workspaceId])
    await pool?.query('DELETE FROM public.users WHERE id=ANY($1)', [[firstStaff, secondStaff]])
    await pool?.query('DELETE FROM moc_auth."user" WHERE id=ANY($1)', [[firstStaff, secondStaff]])
    await pool?.end()
  })

  test.each([
    ['approve', 'approved', 20],
    ['reject', 'rejected', 21],
    ['cancel', 'cancelled', 22],
  ])('staff %s requires a review after the requester moves a pending booking', async (action, nextStatus, daysAhead) => {
    const booking = await createBooking(daysAhead)
    const observed = await runStaff('getById', firstStaff, { id: booking.id })
    const store = getPublicSubmissionStore()
    const lookup = await store.lookup(booking.trackingCode)
    await store.update(booking.trackingCode, 'venue_booking', lookup!.updatedAt, { ...booking.data, slotStarts: [booking.otherSlot], recurrence: null })
    const revised = await runStaff('getById', secondStaff, { id: booking.id })
    expect(revised.status).toBe('auto')
    expect(revised.startsAt).not.toBe(observed.startsAt)
    expect(revised.updatedAt).toMatch(/\.\d{6}Z$/)

    const input = { id: booking.id, ...(action === 'cancel' && { reason: 'Staff cancellation' }) }
    await expect(runStaff(action, firstStaff, input)).rejects.toMatchObject({ status: 400, code: 'invalid_input' })
    await expect(runStaff(action, firstStaff, { ...input, expectedUpdatedAt: observed.updatedAt })).rejects.toMatchObject({ status: 409, code: 'stale_venue_booking' })
    expect(await runStaff('getById', firstStaff, { id: booking.id })).toMatchObject({ status: 'auto', updatedAt: revised.updatedAt })
    await expect(runStaff(action, firstStaff, { ...input, expectedUpdatedAt: revised.updatedAt })).resolves.toMatchObject({ status: nextStatus, startsAt: revised.startsAt })
  })

  test('restoring an older cancellation cannot override a second cancellation', async () => {
    const booking = await createBooking(23)
    const original = await runStaff('getById', firstStaff, { id: booking.id })
    const cancel = { id: booking.id, reason: 'First cancellation', expectedUpdatedAt: original.updatedAt }
    const firstCancellation = await runStaff('cancel', firstStaff, cancel)
    const seen = await runStaff('getById', secondStaff, { id: booking.id })
    const restored = await runStaff('restore', secondStaff, { id: booking.id, expectedUpdatedAt: seen.updatedAt })
    const secondCancellation = await runStaff('cancel', secondStaff, { ...cancel, reason: 'Second cancellation', expectedUpdatedAt: restored.updatedAt })

    await expect(runStaff('restore', firstStaff, { id: booking.id, expectedUpdatedAt: firstCancellation.updatedAt })).rejects.toMatchObject({ status: 409, code: 'stale_venue_booking' })
    await expect(runStaff('restore', firstStaff, { id: booking.id, expectedUpdatedAt: secondCancellation.updatedAt })).resolves.toMatchObject({ status: 'auto' })
  })
})
