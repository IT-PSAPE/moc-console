import * as React from 'react'
import type { DragEndEvent, DragStartEvent } from '@dnd-kit/core'
import { MocApiError } from '@moc/sdk/error'
import { beforeEach, expect, test, vi } from 'vitest'
import { createMockReactModule, HookRuntime } from '../../../broadcast/src/features/test-hook-runtime'

type Status = 'available' | 'booked' | 'maintenance'
type Item = { id: string; status: Status; name: string; updatedAt: string }
const toast = vi.fn()
let generation = 0
let workspaceId = 'workspace-a'
const invalidate = vi.fn()
vi.doMock('react', () => ({ ...React, ...createMockReactModule() }))
vi.doMock('@moc/ui/components/feedback/feedback-provider', () => ({ useFeedback: () => ({ toast }) }))
vi.doMock('../../../../../apps/console/src/lib/workspace-context', () => ({ useWorkspace: () => ({ currentWorkspaceId: workspaceId }) }))
vi.doMock('../../../../../apps/console/src/data/workspace-resource-cache', () => ({ invalidateWorkspaceResource: invalidate }))
vi.doMock('../../../../../apps/console/src/data/current-workspace', () => ({ getCurrentWorkspaceGeneration: () => generation }))
const { useKanbanStatusChange } = await import('../../../../../apps/console/src/hooks/use-kanban-status-change')

function deferred<T>() {
  let resolve!: (value: T) => void
  let reject!: (reason: Error) => void
  const promise = new Promise<T>((accept, fail) => { resolve = accept; reject = fail })
  return { promise, resolve, reject }
}

function fixture() {
  const item: Item = { id: 'camera', status: 'available', name: 'Original camera', updatedAt: 'v1' }
  const sync = vi.fn<(item: Item) => void>()
  const persist = vi.fn<(id: string, status: Status, expectedUpdatedAt?: string) => Promise<Item>>()
  const read = vi.fn<(id: string) => Promise<Item | undefined>>().mockResolvedValue(undefined)
  const remove = vi.fn<(id: string) => void>()
  return {
    item, sync, persist, read, remove,
    options: { dataKey: 'item', resources: ['equipment'], getStatus: (item: Item) => item.status, setStatus: (item: Item, status: Status) => ({ ...item, status }), sync, persist, read, remove, statusLabel: (status: Status) => status, errorMessage: 'Please retry.' },
  }
}

function drag(item: Item, status: Status): DragEndEvent {
  return { active: { data: { current: { item } } }, over: { id: status } } as unknown as DragEndEvent
}

async function flush(): Promise<void> {
  for (let index = 0; index < 12; index += 1) await Promise.resolve()
}

beforeEach(() => { generation += 1; workspaceId = 'workspace-a'; toast.mockClear(); invalidate.mockClear() })

test('serializes successive moves and retains latest intent with authoritative server metadata', async () => {
  const f = fixture()
  const first = deferred<Item>()
  const second = deferred<Item>()
  f.persist.mockReturnValueOnce(first.promise).mockReturnValueOnce(second.promise)
  const runtime = new HookRuntime(useKanbanStatusChange<Item, Status>)
  const board = runtime.render(f.options)
  const moveOne = board.actions.handleDragEnd(drag(f.item, 'booked'))
  const moveTwo = board.actions.handleDragEnd(drag({ ...f.item, status: 'booked' }, 'maintenance'))
  expect(f.sync.mock.lastCall?.[0].status).toBe('maintenance')
  await flush()
  expect(f.persist.mock.calls).toEqual([['camera', 'booked']])
  first.resolve({ ...f.item, status: 'booked', name: 'Server name', updatedAt: 'v2' })
  await moveOne
  await flush()
  expect(f.persist.mock.calls).toEqual([['camera', 'booked'], ['camera', 'maintenance']])
  expect(f.sync.mock.lastCall?.[0]).toEqual({ ...f.item, status: 'maintenance', name: 'Server name', updatedAt: 'v2' })
  expect(toast).not.toHaveBeenCalled()
  second.resolve({ ...f.item, status: 'maintenance', name: 'Latest server name', updatedAt: 'v3' })
  await moveTwo
  expect(f.sync.mock.lastCall?.[0].updatedAt).toBe('v3')
  expect(toast).toHaveBeenCalledExactlyOnceWith({ title: 'Moved to maintenance', variant: 'success' })
  runtime.unmount()
})

test('versioned queued moves use the exact observed version and then the saved version', async () => {
  const f = fixture()
  const original = { ...f.item, updatedAt: '2026-11-18T08:12:34.123456Z' }
  const checkout = { ...original, status: 'booked' as const, updatedAt: '2026-11-18T08:12:34.123457Z' }
  const first = deferred<Item>()
  f.persist.mockReturnValueOnce(first.promise).mockResolvedValueOnce({ ...checkout, status: 'maintenance' })
  const runtime = new HookRuntime(useKanbanStatusChange<Item, Status>)
  const board = runtime.render({ ...f.options, requiresVersion: true })
  const one = board.actions.handleDragEnd(drag(original, 'booked'))
  const two = board.actions.handleDragEnd(drag({ ...original, status: 'booked' }, 'maintenance'))
  await flush()
  expect(f.persist.mock.calls).toEqual([['camera', 'booked', original.updatedAt]])
  first.resolve(checkout)
  await Promise.all([one, two])
  expect(f.persist.mock.calls).toEqual([['camera', 'booked', original.updatedAt], ['camera', 'maintenance', checkout.updatedAt]])
  runtime.unmount()
})

test('a server refresh during a versioned drag does not replace the version the user picked up', async () => {
  const f = fixture()
  const refreshed: Item = { ...f.item, updatedAt: 'v2', name: 'Updated remotely' }
  f.read.mockResolvedValue(refreshed)
  f.persist.mockRejectedValueOnce(new MocApiError('Changed elsewhere', { status: 409, code: 'stale_booking' }))
  const runtime = new HookRuntime(useKanbanStatusChange<Item, Status>)
  const board = runtime.render({ ...f.options, requiresVersion: true })
  board.actions.handleDragStart(drag(f.item, 'booked') as unknown as DragStartEvent)
  await runtime.rerender().actions.handleDragEnd(drag(refreshed, 'booked'))
  expect(f.persist).toHaveBeenCalledExactlyOnceWith(f.item.id, 'booked', f.item.updatedAt)
  expect(f.sync.mock.lastCall?.[0]).toEqual(refreshed)
  runtime.unmount()
})

test('a version conflict reloads the item, drops queued moves, and leaves a fresh drag available', async () => {
  const f = fixture()
  const first = deferred<Item>()
  const authoritative: Item = { ...f.item, name: 'Server revision', updatedAt: 'v4' }
  f.read.mockResolvedValue(authoritative)
  f.persist.mockReturnValueOnce(first.promise).mockResolvedValueOnce({ ...authoritative, status: 'maintenance', updatedAt: 'v5' })
  const runtime = new HookRuntime(useKanbanStatusChange<Item, Status>)
  const board = runtime.render({ ...f.options, requiresVersion: true })
  const one = board.actions.handleDragEnd(drag(f.item, 'booked'))
  const two = board.actions.handleDragEnd(drag({ ...f.item, status: 'booked' }, 'maintenance'))
  first.reject(new MocApiError('Changed elsewhere', { status: 409, code: 'stale_booking' }))
  await Promise.all([one, two])
  expect(f.persist.mock.calls).toEqual([['camera', 'booked', 'v1']])
  expect(f.read).toHaveBeenCalledExactlyOnceWith('camera')
  expect(f.sync.mock.lastCall?.[0]).toEqual(authoritative)
  expect(toast).toHaveBeenCalledExactlyOnceWith({ title: 'Failed to update status', description: 'Changed elsewhere', variant: 'error' })
  await board.actions.handleDragEnd(drag(authoritative, 'maintenance'))
  expect(f.persist.mock.lastCall).toEqual(['camera', 'maintenance', 'v4'])
  runtime.unmount()
})

test('an obsolete failure neither rolls back nor toasts and the next intent still saves', async () => {
  const f = fixture()
  const first = deferred<Item>()
  f.persist.mockReturnValueOnce(first.promise).mockResolvedValueOnce({ ...f.item, status: 'maintenance', updatedAt: 'v2' })
  const runtime = new HookRuntime(useKanbanStatusChange<Item, Status>)
  const board = runtime.render(f.options)
  const moveOne = board.actions.handleDragEnd(drag(f.item, 'booked'))
  await flush()
  const moveTwo = board.actions.handleDragEnd(drag({ ...f.item, status: 'booked' }, 'maintenance'))
  first.reject(new Error('First write unavailable'))
  await Promise.all([moveOne, moveTwo])
  expect(f.sync.mock.calls.map(([item]) => item.status)).toEqual(['booked', 'maintenance', 'maintenance'])
  expect(f.read).not.toHaveBeenCalled()
  expect(toast).toHaveBeenCalledExactlyOnceWith({ title: 'Moved to maintenance', variant: 'success' })
  runtime.unmount()
})

test('a latest failure reads the server instead of restoring an obsolete whole item', async () => {
  const f = fixture()
  const first = deferred<Item>()
  f.persist.mockReturnValueOnce(first.promise).mockRejectedValueOnce(new Error('Second write unavailable'))
  const authoritative: Item = { ...f.item, status: 'booked', name: 'Renamed remotely', updatedAt: 'v4' }
  f.read.mockResolvedValue(authoritative)
  const runtime = new HookRuntime(useKanbanStatusChange<Item, Status>)
  const board = runtime.render(f.options)
  const one = board.actions.handleDragEnd(drag(f.item, 'booked'))
  const two = board.actions.handleDragEnd(drag({ ...f.item, status: 'booked' }, 'maintenance'))
  await flush()
  first.resolve({ ...f.item, status: 'booked', updatedAt: 'v2' })
  await Promise.all([one, two])
  expect(f.read).toHaveBeenCalledExactlyOnceWith('camera')
  expect(f.sync.mock.lastCall?.[0]).toEqual(authoritative)
  expect(toast).toHaveBeenCalledExactlyOnceWith({ title: 'Failed to update status', description: 'Second write unavailable', variant: 'error' })
  runtime.unmount()
})

test('when writes and recovery fail, rollback uses the last confirmed status', async () => {
  const f = fixture()
  f.persist.mockRejectedValue(new Error('Unavailable'))
  f.read.mockRejectedValue(new Error('Offline'))
  const runtime = new HookRuntime(useKanbanStatusChange<Item, Status>)
  const board = runtime.render(f.options)
  await Promise.all([
    board.actions.handleDragEnd(drag(f.item, 'booked')),
    board.actions.handleDragEnd(drag({ ...f.item, status: 'booked' }, 'maintenance')),
  ])
  expect(f.persist.mock.calls).toEqual([['camera', 'booked'], ['camera', 'maintenance']])
  expect(f.sync.mock.lastCall?.[0]).toEqual(f.item)
  expect(toast).toHaveBeenCalledTimes(1)
  runtime.unmount()
})

test('different items save concurrently', async () => {
  const f = fixture()
  const first = deferred<Item>()
  const second = deferred<Item>()
  f.persist.mockReturnValueOnce(first.promise).mockReturnValueOnce(second.promise)
  const runtime = new HookRuntime(useKanbanStatusChange<Item, Status>)
  const board = runtime.render(f.options)
  const other = { ...f.item, id: 'tripod' }
  const one = board.actions.handleDragEnd(drag(f.item, 'booked'))
  const two = board.actions.handleDragEnd(drag(other, 'maintenance'))
  await flush()
  expect(f.persist.mock.calls).toEqual([['camera', 'booked'], ['tripod', 'maintenance']])
  second.resolve({ ...other, status: 'maintenance' })
  await two
  first.resolve({ ...f.item, status: 'booked' })
  await one
  runtime.unmount()
})

test('unmount completes accepted queued writes and reconciles cache without stale feedback', async () => {
  const f = fixture()
  const first = deferred<Item>()
  f.persist.mockReturnValueOnce(first.promise).mockResolvedValueOnce({ ...f.item, status: 'maintenance', updatedAt: 'v3' })
  const runtime = new HookRuntime(useKanbanStatusChange<Item, Status>)
  const board = runtime.render(f.options)
  const one = board.actions.handleDragEnd(drag(f.item, 'booked'))
  const two = board.actions.handleDragEnd(drag({ ...f.item, status: 'booked' }, 'maintenance'))
  await flush()
  runtime.unmount()
  first.resolve({ ...f.item, status: 'booked', updatedAt: 'v2' })
  await Promise.all([one, two])
  expect(f.persist.mock.calls).toEqual([['camera', 'booked'], ['camera', 'maintenance']])
  expect(f.sync.mock.lastCall?.[0]).toEqual({ ...f.item, status: 'maintenance', updatedAt: 'v3' })
  expect(toast).not.toHaveBeenCalled()
})

test.each([['success', false], ['failure', false], ['success', true], ['failure', true]] as const)('A to B to A invalidates captured cache after %s (return before settlement: %s)', async (outcome, returnBeforeSettlement) => {
  const f = fixture()
  const first = deferred<Item>()
  f.persist.mockReturnValueOnce(first.promise)
  const runtime = new HookRuntime(useKanbanStatusChange<Item, Status>)
  const old = runtime.render(f.options)
  const one = old.actions.handleDragEnd(drag(f.item, 'booked'))
  const two = old.actions.handleDragEnd(drag({ ...f.item, status: 'booked' }, 'maintenance'))
  await flush()
  generation += 1
  workspaceId = 'workspace-b'
  runtime.render(f.options)
  if (returnBeforeSettlement) {
    generation += 1
    workspaceId = 'workspace-a'
    runtime.render(f.options)
  }
  const count = f.sync.mock.calls.length
  if (outcome === 'success') first.resolve({ ...f.item, status: 'booked' })
  else first.reject(new Error('Old scope failed'))
  await Promise.all([one, two])
  await old.actions.handleDragEnd(drag(f.item, 'maintenance'))
  expect(f.read).not.toHaveBeenCalled()
  expect(f.persist).toHaveBeenCalledTimes(1)
  expect(invalidate.mock.calls).toEqual([['workspace-a', 'equipment'], ['workspace-a', 'equipment']])
  expect(f.sync).toHaveBeenCalledTimes(count)
  expect(toast).not.toHaveBeenCalled()
  if (!returnBeforeSettlement) { generation += 1; workspaceId = 'workspace-a' }
  const fresh = runtime.render(f.options)
  f.persist.mockResolvedValueOnce({ ...f.item, status: 'maintenance', name: 'New scope' })
  await fresh.actions.handleDragEnd(drag(f.item, 'maintenance'))
  expect(f.sync.mock.lastCall?.[0].name).toBe('New scope')
  runtime.unmount()
})

test('an authoritative recovery cannot overwrite an intent added while its read was pending', async () => {
  const f = fixture()
  const recovery = deferred<Item | undefined>()
  const second = deferred<Item>()
  f.persist.mockRejectedValueOnce(new Error('Lost response')).mockReturnValueOnce(second.promise)
  f.read.mockReturnValueOnce(recovery.promise)
  const runtime = new HookRuntime(useKanbanStatusChange<Item, Status>)
  const board = runtime.render(f.options)
  const one = board.actions.handleDragEnd(drag(f.item, 'booked'))
  await flush()
  expect(f.read).toHaveBeenCalledTimes(1)
  const two = board.actions.handleDragEnd(drag({ ...f.item, status: 'booked' }, 'maintenance'))
  recovery.resolve({ ...f.item, status: 'booked', name: 'Recovered name', updatedAt: 'v2' })
  await one
  expect(f.sync.mock.lastCall?.[0]).toEqual({ ...f.item, status: 'maintenance', name: 'Recovered name', updatedAt: 'v2' })
  expect(toast).not.toHaveBeenCalled()
  second.resolve({ ...f.item, status: 'maintenance', updatedAt: 'v3' })
  await two
  runtime.unmount()
})

test('remounted boards wait for an earlier in-flight write for the same item', async () => {
  const f = fixture()
  const first = deferred<Item>()
  f.persist.mockReturnValueOnce(first.promise).mockResolvedValueOnce({ ...f.item, status: 'maintenance' })
  const oldRuntime = new HookRuntime(useKanbanStatusChange<Item, Status>)
  const one = oldRuntime.render(f.options).actions.handleDragEnd(drag(f.item, 'booked'))
  await flush()
  oldRuntime.unmount()
  const runtime = new HookRuntime(useKanbanStatusChange<Item, Status>)
  const two = runtime.render(f.options).actions.handleDragEnd(drag(f.item, 'maintenance'))
  await flush()
  expect(f.persist).toHaveBeenCalledTimes(1)
  first.resolve({ ...f.item, status: 'booked' })
  await Promise.all([one, two])
  expect(f.persist.mock.calls).toEqual([['camera', 'booked'], ['camera', 'maintenance']])
  expect(f.sync.mock.lastCall?.[0].status).toBe('maintenance')
  expect(toast).toHaveBeenCalledTimes(1)
  runtime.unmount()
})

test('unmount settles successful writes and related cache refresh without stale feedback', async () => {
  const f = fixture()
  const first = deferred<Item>()
  const onPersist = vi.fn<() => Promise<void>>().mockResolvedValue(undefined)
  f.persist.mockReturnValueOnce(first.promise).mockResolvedValueOnce({ ...f.item, status: 'maintenance', updatedAt: 'v3' })
  const runtime = new HookRuntime(useKanbanStatusChange<Item, Status>)
  const board = runtime.render({ ...f.options, onPersist })
  const one = board.actions.handleDragEnd(drag(f.item, 'booked'))
  const two = board.actions.handleDragEnd(drag({ ...f.item, status: 'booked' }, 'maintenance'))
  await flush()
  runtime.unmount()
  first.resolve({ ...f.item, status: 'booked', updatedAt: 'v2' })
  await Promise.all([one, two])
  expect(f.persist).toHaveBeenCalledTimes(2)
  expect(f.sync.mock.lastCall?.[0]).toEqual({ ...f.item, status: 'maintenance', updatedAt: 'v3' })
  expect(onPersist).toHaveBeenCalledTimes(2)
  expect(toast).not.toHaveBeenCalled()
})

test('workspace changes during recovery suppress the readback and the queued old-scope write', async () => {
  const f = fixture()
  const recovery = deferred<Item | undefined>()
  f.persist.mockRejectedValueOnce(new Error('Unavailable'))
  f.read.mockReturnValueOnce(recovery.promise)
  const runtime = new HookRuntime(useKanbanStatusChange<Item, Status>)
  const board = runtime.render(f.options)
  const one = board.actions.handleDragEnd(drag(f.item, 'booked'))
  await flush()
  const two = board.actions.handleDragEnd(drag({ ...f.item, status: 'booked' }, 'maintenance'))
  generation += 1
  runtime.render(f.options)
  const count = f.sync.mock.calls.length
  recovery.resolve({ ...f.item, name: 'Old workspace item' })
  await Promise.all([one, two])
  expect(f.persist).toHaveBeenCalledTimes(1)
  expect(f.sync).toHaveBeenCalledTimes(count)
  expect(toast).not.toHaveBeenCalled()
  runtime.unmount()
})

test('a failed last move restores an authoritative read without losing server metadata', async () => {
  const f = fixture()
  const first = deferred<Item>()
  f.persist.mockReturnValueOnce(first.promise).mockRejectedValueOnce(new Error('Last write failed'))
  const latest = { ...f.item, status: 'booked' as const, name: 'Current server name', updatedAt: 'v3' }
  f.read.mockResolvedValueOnce(latest)
  const runtime = new HookRuntime(useKanbanStatusChange<Item, Status>)
  const board = runtime.render(f.options)
  const one = board.actions.handleDragEnd(drag(f.item, 'booked'))
  const two = board.actions.handleDragEnd(drag({ ...f.item, status: 'booked' }, 'maintenance'))
  first.resolve({ ...f.item, status: 'booked', updatedAt: 'v2' })
  await Promise.all([one, two])
  expect(f.read).toHaveBeenCalledExactlyOnceWith('camera')
  expect(f.sync.mock.lastCall?.[0]).toEqual(latest)
  expect(toast).toHaveBeenCalledExactlyOnceWith({ title: 'Failed to update status', description: 'Last write failed', variant: 'error' })
  runtime.unmount()
})

test('if readback is unavailable the last confirmed write supplies the rollback', async () => {
  const f = fixture()
  const first = deferred<Item>()
  const confirmed = { ...f.item, status: 'booked' as const, name: 'Confirmed metadata', updatedAt: 'v2' }
  f.persist.mockReturnValueOnce(first.promise).mockRejectedValueOnce(new Error('Last write failed'))
  f.read.mockRejectedValueOnce(new Error('Readback failed'))
  const runtime = new HookRuntime(useKanbanStatusChange<Item, Status>)
  const board = runtime.render(f.options)
  const one = board.actions.handleDragEnd(drag(f.item, 'booked'))
  const two = board.actions.handleDragEnd(drag({ ...f.item, status: 'booked' }, 'maintenance'))
  first.resolve(confirmed)
  await Promise.all([one, two])
  expect(f.sync.mock.lastCall?.[0]).toEqual(confirmed)
  runtime.unmount()
})

test('unmount still applies an in-flight authoritative read to the captured cache', async () => {
  const f = fixture()
  const recovery = deferred<Item | undefined>()
  f.persist.mockRejectedValueOnce(new Error('Write failed'))
  f.read.mockReturnValueOnce(recovery.promise)
  const runtime = new HookRuntime(useKanbanStatusChange<Item, Status>)
  const one = runtime.render(f.options).actions.handleDragEnd(drag(f.item, 'booked'))
  await flush()
  runtime.unmount()
  const latest = { ...f.item, name: 'Current server metadata' }
  recovery.resolve(latest)
  await one
  expect(f.persist).toHaveBeenCalledTimes(1)
  expect(f.sync.mock.lastCall?.[0]).toEqual(latest)
  expect(toast).not.toHaveBeenCalled()
})

test('retained drag handlers cannot change a new scope drag overlay', async () => {
  const f = fixture()
  const runtime = new HookRuntime(useKanbanStatusChange<Item, Status>)
  const old = runtime.render(f.options)
  generation += 1
  const fresh = runtime.render(f.options)
  const currentItem = { ...f.item, id: 'fresh-camera' }
  fresh.actions.handleDragStart(drag(currentItem, 'booked') as unknown as Parameters<typeof fresh.actions.handleDragStart>[0])
  old.actions.handleDragStart(drag(f.item, 'booked') as unknown as Parameters<typeof old.actions.handleDragStart>[0])
  await old.actions.handleDragEnd(drag(f.item, 'booked'))
  expect(runtime.rerender().state.activeItem).toEqual(currentItem)
  runtime.unmount()
  await fresh.actions.handleDragEnd(drag(currentItem, 'booked'))
  expect(f.persist).not.toHaveBeenCalled()
})

test('a failed held write after unmount recovers the cache instead of leaving the optimistic status', async () => {
  const f = fixture()
  const pending = deferred<Item>()
  f.persist.mockReturnValueOnce(pending.promise)
  f.read.mockResolvedValueOnce(f.item)
  const runtime = new HookRuntime(useKanbanStatusChange<Item, Status>)
  const one = runtime.render(f.options).actions.handleDragEnd(drag(f.item, 'booked'))
  await flush()
  runtime.unmount()
  pending.reject(new Error('Status write failed'))
  await one
  expect(f.read).toHaveBeenCalledExactlyOnceWith('camera')
  expect(f.sync.mock.lastCall?.[0]).toEqual(f.item)
  expect(toast).not.toHaveBeenCalled()
})

test('a confirmed missing read removes the entity and cancels its queued writes', async () => {
  const f = fixture()
  const recovery = deferred<Item | undefined>()
  f.persist.mockRejectedValueOnce(new Error('Entity was deleted'))
  f.read.mockReturnValueOnce(recovery.promise)
  const runtime = new HookRuntime(useKanbanStatusChange<Item, Status>)
  const board = runtime.render(f.options)
  const one = board.actions.handleDragEnd(drag(f.item, 'booked'))
  await flush()
  const two = board.actions.handleDragEnd(drag({ ...f.item, status: 'booked' }, 'maintenance'))
  runtime.unmount()
  recovery.resolve(undefined)
  await Promise.all([one, two])
  expect(f.remove).toHaveBeenCalledExactlyOnceWith('camera')
  expect(f.persist).toHaveBeenCalledTimes(1)
  expect(f.sync).toHaveBeenCalledTimes(2)
  expect(toast).not.toHaveBeenCalled()
})

test('a failed old-board response cannot roll back the latest remounted-board intent', async () => {
  const f = fixture()
  const first = deferred<Item>()
  const second = deferred<Item>()
  f.persist.mockReturnValueOnce(first.promise).mockReturnValueOnce(second.promise)
  const oldRuntime = new HookRuntime(useKanbanStatusChange<Item, Status>)
  const one = oldRuntime.render(f.options).actions.handleDragEnd(drag(f.item, 'booked'))
  await flush()
  oldRuntime.unmount()
  const runtime = new HookRuntime(useKanbanStatusChange<Item, Status>)
  const two = runtime.render(f.options).actions.handleDragEnd(drag({ ...f.item, status: 'booked' }, 'maintenance'))
  first.reject(new Error('Obsolete board failed'))
  await one
  await flush()
  expect(f.read).not.toHaveBeenCalled()
  expect(f.sync.mock.lastCall?.[0].status).toBe('maintenance')
  expect(toast).not.toHaveBeenCalled()
  second.resolve({ ...f.item, status: 'maintenance' })
  await two
  expect(toast).toHaveBeenCalledExactlyOnceWith({ title: 'Moved to maintenance', variant: 'success' })
  runtime.unmount()
})
