import { randomUUID } from 'node:crypto'
import { Pool, type PoolClient } from 'pg'
import { afterAll, beforeAll, describe, expect, test, vi } from 'vitest'
import type { NotificationSettings } from '../../../../../packages/sdk/src/notification-settings'
import type { PlatformOperation } from '../../../../../apps/api/server/platform/context'
import { operations } from '../../../../../apps/api/server/platform/notification-settings'

const databaseUrl = process.env.MOC_TEST_DATABASE_URL
const suite = databaseUrl ? describe : describe.skip
const pool = databaseUrl ? new Pool({ connectionString: databaseUrl }) : null
const userId = randomUUID()
const viewerId = randomUUID()
const workspaceIds: string[] = []
const defaults = { autoArchiveCompletedRequestsDays: 7, autoArchiveReturnedBookingsDays: 7, timezone: 'Africa/Harare', dateFormat: 'day-month-time' }
const existing = { autoArchiveCompletedRequestsDays: 30, autoArchiveReturnedBookingsDays: 40, timezone: 'America/New_York', dateFormat: 'day-month-year-time' }
type Patch = { operation: PlatformOperation; input: Record<string, number | string> }

async function createWorkspace(seed: boolean): Promise<string> {
  if (!pool) throw new Error('MOC_TEST_DATABASE_URL is required')
  const id = randomUUID()
  workspaceIds.push(id)
  await pool.query('INSERT INTO public.workspaces (id,name,slug) VALUES ($1,$2,$3)', [id, `Équipe settings ${id}`, `settings-${id}`])
  await pool.query("INSERT INTO public.workspace_users (workspace_id,user_id,role_id) SELECT $1,$2,id FROM public.roles WHERE name='admin'", [id, userId])
  await pool.query('DELETE FROM public.notification_settings WHERE workspace_id=$1', [id])
  if (seed) await pool.query('INSERT INTO public.notification_settings (workspace_id,auto_archive_completed_requests_days,auto_archive_returned_bookings_days,timezone,date_format) VALUES ($1,$2,$3,$4,$5)', [id, existing.autoArchiveCompletedRequestsDays, existing.autoArchiveReturnedBookingsDays, existing.timezone, existing.dateFormat])
  return id
}

async function beginActor(client: PoolClient, workspaceId: string, actorId = userId): Promise<void> {
  await client.query('BEGIN')
  await client.query('SET LOCAL ROLE moc_app')
  await client.query("SET LOCAL lock_timeout='5s'")
  await client.query("SELECT set_config('moc.user_id',$1,true), set_config('moc.workspace_id',$2,true)", [actorId, workspaceId])
}

async function writeConcurrently(workspaceId: string, firstPatch: Patch, secondPatch: Patch): Promise<{ first: NotificationSettings; second: NotificationSettings }> {
  if (!pool) throw new Error('MOC_TEST_DATABASE_URL is required')
  const [first, second] = await Promise.all([pool.connect(), pool.connect()])
  let secondWrite: Promise<unknown> | null = null
  try {
    await beginActor(first, workspaceId)
    await beginActor(second, workspaceId)
    const firstResult = await firstPatch.operation.run({ db: first, workspaceId, userId }, firstPatch.input) as NotificationSettings
    const pid = (await second.query<{ pid: number }>('SELECT pg_backend_pid() AS pid')).rows[0].pid
    secondWrite = secondPatch.operation.run({ db: second, workspaceId, userId }, secondPatch.input)
    // Attach a rejection handler while proving that PostgreSQL actually queued the second writer.
    void secondWrite.catch(() => undefined)
    await vi.waitFor(async () => {
      const wait = await pool.query<{ wait_event_type: string | null }>('SELECT wait_event_type FROM pg_stat_activity WHERE pid=$1', [pid])
      expect(wait.rows[0]?.wait_event_type).toBe('Lock')
    }, { timeout: 2_000, interval: 10 })
    await first.query('COMMIT')
    const secondResult = await secondWrite as NotificationSettings
    await second.query('COMMIT')
    return { first: firstResult, second: secondResult }
  } finally {
    await first.query('ROLLBACK')
    await secondWrite?.catch(() => undefined)
    await second.query('ROLLBACK')
    first.release()
    second.release()
  }
}

suite('atomic notification settings patches against PostgreSQL', () => {
  beforeAll(async () => {
    if (!pool) return
    expect((await pool.query<{ server_encoding: string }>('SHOW server_encoding')).rows[0].server_encoding).toBe('UTF8')
    for (const id of [userId, viewerId]) {
      await pool.query('INSERT INTO moc_auth."user" (id,name,email) VALUES ($1,$2,$3)', [id, 'Équipe settings', `${id}@example.test`])
      await pool.query('INSERT INTO public.users (id,name,surname,email) VALUES ($1,$2,$3,$4)', [id, 'Équipe', 'Settings', `${id}@example.test`])
    }
    expect((await pool.query<{ name: string }>('SELECT name FROM public.users WHERE id=$1', [userId])).rows[0].name).toBe('Équipe')
  })

  afterAll(async () => {
    if (!pool) return
    const client = await pool.connect()
    try {
      await client.query('BEGIN')
      // Limit fixture-only trigger suppression to this cleanup transaction and its own records.
      await client.query("SET LOCAL session_replication_role='replica'")
      await client.query('DELETE FROM public.notification_settings WHERE workspace_id=ANY($1::uuid[])', [workspaceIds])
      await client.query('DELETE FROM public.workspace_users WHERE workspace_id=ANY($1::uuid[])', [workspaceIds])
      await client.query('DELETE FROM public.workspaces WHERE id=ANY($1::uuid[])', [workspaceIds])
      await client.query('DELETE FROM public.users WHERE id=ANY($1::uuid[])', [[userId, viewerId]])
      await client.query('DELETE FROM moc_auth."user" WHERE id=ANY($1::uuid[])', [[userId, viewerId]])
      await client.query('COMMIT')
    } catch (error) {
      await client.query('ROLLBACK')
      throw error
    } finally {
      client.release()
      await pool.end()
    }
  })

  test.each([false, true])('archive patches retain both fields with pre-existing row=%s in both commit orders', async seed => {
    for (const reverse of [false, true]) {
      const workspaceId = await createWorkspace(seed)
      const patches: Patch[] = [
        { operation: operations.updateAutoArchiveDays, input: { completedRequestsDays: 10 } },
        { operation: operations.updateAutoArchiveDays, input: { returnedBookingsDays: 20 } },
      ]
      if (reverse) patches.reverse()
      const result = await writeConcurrently(workspaceId, patches[0], patches[1])
      const preserved = seed ? existing : defaults
      expect(result.first).toEqual({ workspaceId, ...preserved, ...(reverse ? { autoArchiveReturnedBookingsDays: 20 } : { autoArchiveCompletedRequestsDays: 10 }) })
      expect(result.second).toEqual({ workspaceId, ...preserved, autoArchiveCompletedRequestsDays: 10, autoArchiveReturnedBookingsDays: 20 })
      const client = await pool!.connect()
      try {
        await beginActor(client, workspaceId)
        expect(await operations.get.run({ db: client, workspaceId, userId }, null)).toEqual(result.second)
      } finally { await client.query('ROLLBACK'); client.release() }
    }
  })

  test.each([false, true])('format patches retain both fields with pre-existing row=%s in both commit orders', async seed => {
    for (const reverse of [false, true]) {
      const workspaceId = await createWorkspace(seed)
      const patches: Patch[] = [
        { operation: operations.updateMessageFormat, input: { timezone: 'Europe/London' } },
        { operation: operations.updateMessageFormat, input: { dateFormat: 'weekday-24h' } },
      ]
      if (reverse) patches.reverse()
      const result = await writeConcurrently(workspaceId, patches[0], patches[1])
      const preserved = seed ? existing : defaults
      expect(result.first).toEqual({ workspaceId, ...preserved, ...(reverse ? { dateFormat: 'weekday-24h' } : { timezone: 'Europe/London' }) })
      expect(result.second).toEqual({ workspaceId, ...preserved, timezone: 'Europe/London', dateFormat: 'weekday-24h' })
    }
  })

  test('viewer RLS rejects a settings patch without changing either saved value', async () => {
    if (!pool) throw new Error('MOC_TEST_DATABASE_URL is required')
    const workspaceId = await createWorkspace(true)
    await pool.query("INSERT INTO public.workspace_users (workspace_id,user_id,role_id) SELECT $1,$2,id FROM public.roles WHERE name='viewer'", [workspaceId, viewerId])
    const client = await pool.connect()
    try {
      await beginActor(client, workspaceId, viewerId)
      await expect(operations.updateAutoArchiveDays.run({ db: client, workspaceId, userId: viewerId }, { completedRequestsDays: 10 })).rejects.toThrow(/row-level security/i)
    } finally { await client.query('ROLLBACK'); client.release() }
    const row = await pool.query<{ auto_archive_completed_requests_days: number; auto_archive_returned_bookings_days: number }>('SELECT auto_archive_completed_requests_days,auto_archive_returned_bookings_days FROM public.notification_settings WHERE workspace_id=$1', [workspaceId])
    expect(row.rows[0]).toEqual({ auto_archive_completed_requests_days: 30, auto_archive_returned_bookings_days: 40 })
  })
})
