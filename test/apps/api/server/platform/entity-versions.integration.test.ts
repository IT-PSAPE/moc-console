import { randomUUID } from 'node:crypto'
import { Pool } from 'pg'
import { afterAll, beforeAll, describe, expect, test } from 'vitest'
import { reconcileEntityData } from '../../../../../apps/console/src/data/entity-cache-version'

const databaseUrl = process.env.MOC_TEST_DATABASE_URL
const suite = databaseUrl ? describe : describe.skip
const pool = databaseUrl ? new Pool({ connectionString: databaseUrl }) : null
const workspaceId = randomUUID()
const bookingId = randomUUID()

type BookingVersion = { bookedBy: string; updatedAt: string }
const fields = 'booked_by AS "bookedBy", updated_at::text AS "updatedAt"'

suite('monotonic entity versions against PostgreSQL', () => {
  beforeAll(async () => {
    await pool!.query(
      "INSERT INTO public.workspaces (id, name, slug) VALUES ($1, 'Version test', $2)",
      [workspaceId, `versions-${workspaceId}`],
    )
    await pool!.query(
      `INSERT INTO public.bookings (id, workspace_id, title, booked_by, checked_out_at, expected_return_at)
       VALUES ($1, $2, 'Version test', 'Production team', now() + interval '1 day', now() + interval '2 days')`,
      [bookingId, workspaceId],
    )
  })

  afterAll(async () => {
    try {
      await pool!.query('DELETE FROM public.workspaces WHERE id = $1', [workspaceId])
    } finally {
      await pool!.end()
    }
  })

  test('a compare-and-swap committed by an older transaction publishes a newer version', async () => {
    const earlier = await pool!.connect()
    try {
      await earlier.query('BEGIN')
      const firstSave = await pool!.query<BookingVersion>(
        `UPDATE public.bookings SET booked_by = 'Media team' WHERE id = $1 RETURNING ${fields}`,
        [bookingId],
      )
      const seen = firstSave.rows[0]
      const secondSave = await earlier.query<BookingVersion>(
        `UPDATE public.bookings SET booked_by = 'Events team'
         WHERE id = $1 AND updated_at = $2::timestamptz RETURNING ${fields}`,
        [bookingId, seen.updatedAt],
      )
      expect(secondSave.rowCount).toBe(1)
      await earlier.query('COMMIT')
      const committed = secondSave.rows[0]
      const comparison = await pool!.query<{ advanced: boolean }>(
        'SELECT $1::timestamptz > $2::timestamptz AS advanced',
        [committed.updatedAt, seen.updatedAt],
      )
      expect(comparison.rows[0].advanced).toBe(true)
      expect(reconcileEntityData(seen, committed)).toEqual(committed)
    } finally {
      await earlier.query('ROLLBACK')
      earlier.release()
    }
  })

  test('a booking update with no changed data retains the observed version', async () => {
    const before = await pool!.query<BookingVersion>(
      `SELECT ${fields} FROM public.bookings WHERE id = $1`, [bookingId],
    )
    const after = await pool!.query<BookingVersion>(
      `UPDATE public.bookings SET booked_by = booked_by WHERE id = $1 RETURNING ${fields}`, [bookingId],
    )
    expect(after.rows[0]).toEqual(before.rows[0])
  })
})
