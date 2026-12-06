import { afterAll, beforeAll, describe, expect, test } from 'vitest'
import { randomUUID } from 'node:crypto'
import { Pool } from 'pg'
import { withActor } from '@moc/backend/database'
import type { Equipment } from '@moc/types/equipment'
import type { EquipmentDraft } from '@moc/sdk/equipment'
import { operations } from '../../../../../apps/api/server/platform/equipment'

const databaseUrl = process.env.MOC_TEST_DATABASE_URL
const suite = databaseUrl ? describe : describe.skip
const pool = databaseUrl ? new Pool({ connectionString: databaseUrl }) : null
const workspaceId = randomUUID()
const actorId = randomUUID()
const otherActorId = randomUUID()
const viewerId = randomUUID()
const viewerRoleId = randomUUID()

function draft(): EquipmentDraft {
  return { id: randomUUID(), name: 'Original camera', serialNumber: randomUUID(), category: 'camera', status: 'available', location: 'Store', lastActiveDate: '2026-11-18T00:00:00Z', thumbnail: null }
}

async function create(value: EquipmentDraft, userId = actorId): Promise<Equipment> {
  return withActor({ userId, workspaceId, role: 'moc_app' }, async db => operations.create.run({ db, userId, workspaceId }, { equipment: value }) as Promise<Equipment>)
}

suite('authenticated creation receipts on PostgreSQL', () => {
  beforeAll(async () => {
    if (!pool) return
    process.env.DATABASE_URL = databaseUrl
    for (const id of [actorId, otherActorId, viewerId]) {
      await pool.query('INSERT INTO moc_auth."user" (id,name,email) VALUES ($1,\'Create receipts\',$2)', [id, `${id}@example.test`])
      await pool.query('INSERT INTO public.users (id,name,surname,email) VALUES ($1,\'Create\',\'Tester\',$2)', [id, `${id}@example.test`])
    }
    await pool.query('INSERT INTO public.workspaces (id,name,slug) VALUES ($1,\'Create receipts\',$2)', [workspaceId, workspaceId])
    await pool.query('INSERT INTO public.workspace_users (workspace_id,user_id,role_id) SELECT $1,actor.id,role.id FROM unnest($2::uuid[]) actor(id) CROSS JOIN public.roles role WHERE role.name=\'admin\'', [workspaceId, [actorId, otherActorId]])
    await pool.query('INSERT INTO public.roles (id,name,can_read,can_create,can_update,can_delete,can_manage_roles) VALUES ($1,$2,true,false,false,false,false)', [viewerRoleId, `receipt-viewer-${viewerRoleId}`])
    await pool.query('INSERT INTO public.workspace_users (workspace_id,user_id,role_id) VALUES ($1,$2,$3)', [workspaceId, viewerId, viewerRoleId])
  })

  afterAll(async () => {
    if (!pool) return
    const db = await pool.connect()
    try {
      await db.query('BEGIN')
      await db.query('DELETE FROM public.workspaces WHERE id=$1', [workspaceId])
      await db.query('DELETE FROM public.users WHERE id=ANY($1::uuid[])', [[actorId, otherActorId, viewerId]])
      await db.query('DELETE FROM moc_auth."user" WHERE id=ANY($1::uuid[])', [[actorId, otherActorId, viewerId]])
      await db.query('DELETE FROM public.roles WHERE id=$1', [viewerRoleId])
      await db.query('COMMIT')
    } catch (error) {
      await db.query('ROLLBACK')
      throw error
    } finally { db.release(); await pool.end() }
  })

  test('concurrent retries create one entity and one receipt', async () => {
    const value = draft()
    const results = await Promise.all([create(value), create(value)])
    expect(results[0]).toEqual(results[1])
    const rows = await pool!.query('SELECT (SELECT count(*) FROM equipment WHERE id=$1) AS entities,(SELECT count(*) FROM moc_private.entity_creation_receipts WHERE entity_id=$1) AS receipts', [value.id])
    expect(rows.rows[0]).toEqual({ entities: '1', receipts: '1' })
  })

  test('replayed edited payloads return canonical details without overwriting subsequent changes', async () => {
    const value = draft()
    await create(value)
    await pool!.query('UPDATE equipment SET name=\'Renamed by another operator\',location=\'Annex\' WHERE id=$1', [value.id])
    const replay = await create({ ...value, name: 'Changed retry', location: 'Changed retry location' })
    expect(replay.name).toBe('Renamed by another operator')
    expect(replay.location).toBe('Annex')
    const persisted = await pool!.query('SELECT name,location FROM equipment WHERE id=$1', [value.id])
    expect(persisted.rows[0]).toEqual({ name: 'Renamed by another operator', location: 'Annex' })
  })

  test('completed receipt survives deletion and rejects resurrection', async () => {
    const value = draft()
    await create(value)
    await pool!.query('DELETE FROM equipment WHERE id=$1', [value.id])
    await expect(create(value)).rejects.toMatchObject({ code: 'creation_removed', status: 409 })
    expect((await pool!.query('SELECT count(*) FROM equipment WHERE id=$1', [value.id])).rows[0].count).toBe('0')
  })

  test('a receipt cannot disclose another creator’s canonical record', async () => {
    const value = draft()
    await create(value)
    await expect(create(value, otherActorId)).rejects.toMatchObject({ code: '23505' })
  })

  test('current create permission is enforced on replay', async () => {
    const value = draft()
    await create(value)
    await pool!.query('UPDATE workspace_users SET role_id=$3 WHERE workspace_id=$1 AND user_id=$2', [workspaceId, actorId, viewerRoleId])
    try { await expect(create(value)).rejects.toMatchObject({ code: '42501' }) }
    finally { await pool!.query('UPDATE workspace_users SET role_id=(SELECT id FROM roles WHERE name=\'admin\') WHERE workspace_id=$1 AND user_id=$2', [workspaceId, actorId]) }
  })

  test('creation receipts preserve the existing read-permission boundary', async () => {
    const value = draft()
    await pool!.query('UPDATE roles SET can_create=true,can_read=false WHERE id=$1', [viewerRoleId])
    try { await expect(create(value, viewerId)).rejects.toMatchObject({ status: 404, code: 'not_found' }) }
    finally { await pool!.query('UPDATE roles SET can_create=false,can_read=true WHERE id=$1', [viewerRoleId]) }
    expect((await pool!.query('SELECT count(*) FROM equipment WHERE id=$1', [value.id])).rows[0].count).toBe('0')
    expect((await pool!.query('SELECT count(*) FROM moc_private.entity_creation_receipts WHERE entity_id=$1', [value.id])).rows[0].count).toBe('0')
  })

  test('failed entity insertion rolls its receipt back and allows a corrected retry', async () => {
    const existing = draft()
    await create(existing)
    const retry = { ...draft(), serialNumber: existing.serialNumber }
    await expect(create(retry)).rejects.toMatchObject({ code: '23505' })
    expect((await pool!.query('SELECT count(*) FROM moc_private.entity_creation_receipts WHERE entity_id=$1', [retry.id])).rows[0].count).toBe('0')
    await expect(create({ ...retry, serialNumber: randomUUID() })).resolves.toMatchObject({ id: retry.id })
  })
})
