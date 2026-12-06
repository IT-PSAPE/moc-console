import { afterEach, expect, test, vi } from 'vitest'
import { MocApiError } from '@moc/sdk/error'
import type { EquipmentDraft } from '@moc/sdk/equipment'
import { EntityCreationRecoveryError } from '../../../../../apps/console/src/data/reconcile-entity-creation'

const create = vi.fn()
const getById = vi.fn()
vi.mock('../../../../../apps/console/src/lib/moc-client', () => ({ moc: { equipment: { create, getById } } }))
vi.mock('../../../../../apps/console/src/data/current-workspace', () => ({ getCurrentWorkspaceId: async () => 'captured-workspace' }))
const { createEquipment } = await import('../../../../../apps/console/src/data/mutate-equipment')
const draft: EquipmentDraft = { id: 'stable-attempt', name: 'Camera', serialNumber: 'CAM-001', category: 'camera', location: 'Store', status: 'available', lastActiveDate: '2026-11-18T00:00:00Z', thumbnail: null }
const canonical = { ...draft, bookedBy: null, updatedAt: 'server-version' }

afterEach(() => { vi.clearAllMocks() })

test('a normal equipment create returns the authoritative record without an extra read', async () => {
  create.mockResolvedValueOnce(canonical)
  await expect(createEquipment(draft)).resolves.toEqual(canonical)
  expect(create).toHaveBeenCalledExactlyOnceWith(draft, 'captured-workspace')
  expect(getById).not.toHaveBeenCalled()
})

test.each([new TypeError('Connection lost'), new MocApiError('Response lost', { status: 503, code: 'unavailable' }), new MocApiError('Conflict', { status: 409, code: 'conflict' })])('a rejected create reconciles its original stable ID before reporting failure', async error => {
  create.mockRejectedValueOnce(error)
  getById.mockResolvedValueOnce(canonical)
  await expect(createEquipment(draft)).resolves.toEqual(canonical)
  expect(getById).toHaveBeenCalledExactlyOnceWith(draft.id, 'captured-workspace')
})

test('reconciliation returns changed canonical details for explicit review without issuing an update', async () => {
  create.mockRejectedValueOnce(new TypeError('Connection lost'))
  const newer = { ...canonical, name: 'Already renamed by staff' }
  getById.mockResolvedValueOnce(newer)
  await expect(createEquipment(draft)).resolves.toEqual(newer)
  expect(create).toHaveBeenCalledOnce()
})

test('an unavailable readback retains the original failure for a stable-ID retry', async () => {
  const error = new TypeError('Connection lost')
  create.mockRejectedValueOnce(error)
  getById.mockRejectedValueOnce(new Error('Read unavailable'))
  let failure: unknown
  try { await createEquipment(draft) } catch (caught) { failure = caught }
  expect(failure).toBeInstanceOf(EntityCreationRecoveryError)
  if (!(failure instanceof EntityCreationRecoveryError)) throw new Error('Expected a blocking create-recovery failure.')
  expect(failure.message).toContain('Retry this same form to check whether it was saved')
  expect(failure.feedback).toEqual({ blocking: true })
  expect(failure.cause).toBe(error)
})

test('permission failures cannot be reconciled from a stale read', async () => {
  const error = new MocApiError('Forbidden', { status: 403, code: 'forbidden' })
  create.mockRejectedValueOnce(error)
  await expect(createEquipment(draft)).rejects.toBe(error)
  expect(getById).not.toHaveBeenCalled()
})

test('removed creations require recovery guidance and cannot reconcile from a stale read', async () => {
  const error = new MocApiError('Removed', { status: 409, code: 'creation_removed' })
  create.mockRejectedValueOnce(error)
  const result = createEquipment(draft)
  await expect(result).rejects.toBeInstanceOf(EntityCreationRecoveryError)
  const failure = await result.catch(caught => caught)
  if (!(failure instanceof EntityCreationRecoveryError)) throw new Error('Expected a blocking create-recovery failure.')
  expect(failure.message).toBe('Removed')
  expect(failure.feedback).toEqual({ blocking: true })
  expect(failure.cause).toBe(error)
  expect(getById).not.toHaveBeenCalled()
})
