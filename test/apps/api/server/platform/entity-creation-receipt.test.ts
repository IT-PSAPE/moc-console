import { expect, test, vi } from 'vitest'
import type { PlatformContext } from '../../../../../apps/api/server/platform/context'
import { withEntityCreationReceipt } from '../../../../../apps/api/server/platform/entity-creation-receipt'

function context(replay: boolean): PlatformContext {
  return {
    db: { query: vi.fn(async (sql: string) => ({ rows: replay && sql.startsWith('SELECT entity_id') ? [{ entity_id: 'attempt' }] : [] })) } as unknown as PlatformContext['db'],
    userId: 'actor', workspaceId: 'workspace',
  }
}

test('the first creation claims its immutable actor/workspace identity inside the caller transaction', async () => {
  const current = context(false)
  const create = vi.fn().mockResolvedValue({ id: 'attempt' })
  const read = vi.fn()
  await expect(withEntityCreationReceipt(current, { kind: 'equipment', id: 'attempt' }, create, read)).resolves.toEqual({ id: 'attempt' })
  expect(current.db.query).toHaveBeenNthCalledWith(1, expect.stringContaining('pg_advisory_xact_lock'), ['entity-create:workspace:equipment:attempt'])
  expect(current.db.query).toHaveBeenLastCalledWith(expect.stringContaining('INSERT INTO moc_private.entity_creation_receipts'), ['workspace', 'equipment', 'attempt', 'actor'])
  expect(create).toHaveBeenCalledOnce()
  expect(read).not.toHaveBeenCalled()
})

test('a replay returns canonical state without invoking creation again', async () => {
  const create = vi.fn()
  const canonical = { id: 'attempt', name: 'Renamed since creation' }
  const read = vi.fn().mockResolvedValue(canonical)
  await expect(withEntityCreationReceipt(context(true), { kind: 'equipment', id: 'attempt' }, create, read)).resolves.toBe(canonical)
  expect(create).not.toHaveBeenCalled()
})

test('a removed completed creation cannot be resurrected by a replay', async () => {
  const create = vi.fn()
  await expect(withEntityCreationReceipt(context(true), { kind: 'checklist-template', id: 'attempt' }, create, async () => null)).rejects.toMatchObject({ status: 409, code: 'creation_removed' })
  expect(create).not.toHaveBeenCalled()
})
