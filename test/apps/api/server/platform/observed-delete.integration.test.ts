import { randomUUID } from 'node:crypto'
import { Pool } from 'pg'
import { afterAll, beforeAll, describe, expect, test } from 'vitest'
import { withActor } from '@moc/backend/database'
import { operations as bookings } from '../../../../../apps/api/server/platform/bookings'
import { operations as checklists } from '../../../../../apps/api/server/platform/checklists'
import { operations as equipment } from '../../../../../apps/api/server/platform/equipment'
import { operations as requests } from '../../../../../apps/api/server/platform/requests'
import { beginActor, closeActor, createMembershipFixture, waitForBlocked } from './membership-integrity-fixture'

const databaseUrl = process.env.MOC_TEST_DATABASE_URL
const suite = databaseUrl ? describe : describe.skip
const pool = databaseUrl ? new Pool({ connectionString: databaseUrl }) : null
const version = '2026-10-19T12:00:00.123456Z'
const previousMicrosecond = '2026-10-19T12:00:00.123455Z'
const records = [
  { table: 'requests', operations: requests, field: 'title', insert: `INSERT INTO public.requests
    (id,workspace_id,updated_at,title,category,due_date,requested_by,who,what,when_text,where_text,why,how)
    VALUES ($1,$2,$3,'Before','event',now(),'Member','','','','','','')` },
  { table: 'equipment', operations: equipment, field: 'name', insert: `INSERT INTO public.equipment
    (id,workspace_id,updated_at,name,serial_number,category,status,location)
    VALUES ($1,$2,$3,'Before',$1::uuid::text,'camera','available','Store')` },
  { table: 'bookings', operations: bookings, field: 'title', insert: `INSERT INTO public.bookings
    (id,workspace_id,updated_at,title,booked_by,checked_out_at,expected_return_at)
    VALUES ($1,$2,$3,'Before','Member',now(),now()+interval '1 day')` },
  { table: 'checklists', operations: checklists, field: 'name', kind: 'instance', insert: `INSERT INTO public.checklists
    (id,workspace_id,updated_at,name,description) VALUES ($1,$2,$3,'Before','')` },
  { table: 'checklist_templates', operations: checklists, field: 'name', kind: 'template', insert: `INSERT INTO public.checklist_templates
    (id,workspace_id,updated_at,name,description) VALUES ($1,$2,$3,'Before','')` },
]

suite('Console delete operations against PostgreSQL', () => {
  let workspaceId: string
  let users: string[]

  beforeAll(async () => {
    process.env.DATABASE_URL = databaseUrl
    const fixture = await createMembershipFixture(pool!, 2)
    workspaceId = fixture.workspaceId
    users = fixture.users
  })

  afterAll(async () => {
    await pool!.query('DELETE FROM public.workspaces WHERE id=$1', [workspaceId])
    await pool!.query('DELETE FROM moc_auth."user" WHERE id=ANY($1::uuid[])', [users])
    await pool!.end()
  })

  test.each(records)('$table requires the exact observed version before deletion', async ({ operations, insert, kind, table, field }) => {
    const id = randomUUID()
    await pool!.query(insert, [id, workspaceId, version])
    const identity = kind ? { id, kind } : { id }
    const userId = users[0]
    function invoke(operation: 'delete' | 'getById', input: unknown): Promise<unknown> {
      return withActor({ userId, workspaceId, role: 'moc_app' }, db => operations[operation].run({ db, workspaceId, userId }, input))
    }

    expect(await invoke('getById', { id })).toMatchObject({ id, updatedAt: version })
    await expect(invoke('delete', identity)).rejects.toMatchObject({ status: 400, code: 'invalid_input' })
    expect(Date.parse(previousMicrosecond)).toBe(Date.parse(version))
    await expect(invoke('delete', { ...identity, expectedUpdatedAt: previousMicrosecond })).rejects.toMatchObject({ status: 409, code: 'stale_delete' })
    await pool!.query(`UPDATE public.${table} SET ${field}='By another editor' WHERE id=$1`, [id])
    await expect(invoke('delete', { ...identity, expectedUpdatedAt: version })).rejects.toMatchObject({ status: 409, code: 'stale_delete' })
    const latest = await invoke('getById', { id }) as { updatedAt: string }
    expect(latest).toMatchObject({ [field]: 'By another editor' })
    expect(await invoke('delete', { ...identity, expectedUpdatedAt: latest.updatedAt })).toBeNull()
    await expect(invoke('delete', { ...identity, expectedUpdatedAt: latest.updatedAt })).rejects.toMatchObject({ status: 404, code: 'not_found' })
  })

  test('a request edited under a concurrent row lock survives an already submitted delete', async () => {
    const id = randomUUID()
    await pool!.query(records[0].insert, [id, workspaceId, version])
    const [editorId, deleterId] = users
    const editor = await beginActor(pool!, editorId, workspaceId)
    const deleter = await beginActor(pool!, deleterId, workspaceId)
    try {
      await editor.client.query("UPDATE public.requests SET title='In-flight edit' WHERE id=$1", [id])
      const pending = Promise.allSettled([requests.delete.run({ db: deleter.client, userId: deleterId, workspaceId }, { id, expectedUpdatedAt: version })])
      await waitForBlocked(pool!, deleter, editor)
      await editor.client.query('COMMIT')
      expect(await pending).toMatchObject([{ status: 'rejected', reason: { status: 409, code: 'stale_delete' } }])
      expect((await pool!.query('SELECT title FROM public.requests WHERE id=$1', [id])).rows).toEqual([{ title: 'In-flight edit' }])
    } finally {
      await closeActor(editor)
      await closeActor(deleter)
    }
  })
})
