import * as React from 'react'
import { beforeEach, expect, test, vi } from 'vitest'
import { MocApiError } from '@moc/sdk'
import type { Request } from '@moc/types/requests'
import { HookRuntime, createMockReactModule } from '../../../../broadcast/src/features/test-hook-runtime'
import { deferred, settle } from '../../../../../helpers/async'

const save = vi.fn<(request: Request, workspaceId: string) => Promise<Request>>()
const getById = vi.fn<(id: string, workspaceId: string) => Promise<Request | undefined>>()
const getCurrentWorkspaceId = vi.fn(async () => 'workspace-a')
vi.doMock('react', () => ({ ...React, ...createMockReactModule() }))
vi.doMock('../../../../../../apps/console/src/lib/moc-client', () => ({ moc: { requests: { save, getById } } }))
vi.doMock('../../../../../../apps/console/src/data/current-workspace', () => ({ getCurrentWorkspaceId }))
const { useRequestStore } = await import('../../../../../../apps/console/src/features/requests/use-request-store')

const original: Request = {
  id: 'request', title: 'Original request', status: 'not_started', category: 'event', categoryName: 'Event',
  createdAt: '2026-01-01T00:00:00.000Z', updatedAt: '2026-01-01T00:00:00.123456Z', dueDate: '2027-01-01T00:00:00Z',
  requestedBy: 'Requester', who: 'Team', what: 'Prepare', when: 'Tomorrow', where: 'Hall', why: 'Service', how: 'Setup', flow: 'Original flow',
}
const latest: Request = { ...original, title: 'Concurrent title', status: 'in_progress', updatedAt: '2026-01-01T00:00:01.654321Z' }

function createStore() {
  let initial = original
  const syncRequest = vi.fn((request: Request) => { initial = request })
  const runtime = new HookRuntime(() => useRequestStore(initial, { syncRequest }))
  runtime.render()
  return { runtime, syncRequest }
}

beforeEach(() => {
  vi.resetAllMocks()
  getCurrentWorkspaceId.mockResolvedValue('workspace-a')
})

test('a version conflict retains local edits and refreshes untouched fields before an explicit retry', async () => {
  const refresh = deferred<Request | undefined>()
  save.mockRejectedValueOnce(new MocApiError('Changed elsewhere', { status: 409, code: 'stale_request' }))
  getById.mockReturnValueOnce(refresh.promise)
  const { runtime, syncRequest } = createStore()
  runtime.rerender().actions.updateField('flow', 'Local flow')
  const saving = runtime.rerender().actions.save()
  await settle()
  runtime.rerender().actions.updateField('flow', 'Newer local flow')
  runtime.rerender()
  getCurrentWorkspaceId.mockResolvedValue('workspace-b')
  refresh.resolve(latest)
  await expect(saving).rejects.toThrow('Latest details are loaded and your changes are kept')
  const conflicted = runtime.rerender()
  expect(conflicted.state.original).toEqual(latest)
  expect(conflicted.state.draft).toEqual({ ...latest, flow: 'Newer local flow' })
  expect(conflicted.state.isDirty).toBe(true)
  expect(conflicted.state.isSaving).toBe(false)
  expect(save).toHaveBeenCalledOnce()
  expect(save.mock.calls[0][0].updatedAt).toBe(original.updatedAt)
  expect(getById).toHaveBeenCalledWith(original.id, 'workspace-a')
  expect(syncRequest).toHaveBeenLastCalledWith(latest)
  getCurrentWorkspaceId.mockResolvedValue('workspace-a')
  const persisted = { ...latest, flow: 'Newer local flow', updatedAt: '2026-01-01T00:00:02.987654Z' }
  save.mockResolvedValueOnce(persisted)
  await runtime.rerender().actions.save()
  expect(save.mock.calls[1][0]).toEqual({ ...latest, flow: 'Newer local flow' })
  expect(runtime.rerender().state.draft).toEqual(persisted)
  expect(runtime.rerender().state.isDirty).toBe(false)
})

test('unavailable conflict readback preserves the draft and its original version', async () => {
  save.mockRejectedValueOnce(new MocApiError('Changed elsewhere', { status: 409, code: 'stale_request' }))
  getById.mockRejectedValueOnce(new Error('Read unavailable'))
  const { runtime } = createStore()
  runtime.rerender().actions.updateField('title', 'Keep my title')
  await expect(runtime.rerender().actions.save()).rejects.toThrow('Changed elsewhere')
  expect(runtime.rerender().state.draft).toEqual({ ...original, title: 'Keep my title' })
  expect(runtime.rerender().state.original).toEqual(original)
})

test('a retry of an already committed edit accepts the matching readback and server version', async () => {
  save.mockRejectedValueOnce(new MocApiError('Changed elsewhere', { status: 409, code: 'stale_request' }))
  const persisted = { ...original, flow: 'Committed flow', updatedAt: '2026-01-01T00:00:02.987654Z' }
  getById.mockResolvedValueOnce(persisted)
  const { runtime } = createStore()
  runtime.rerender().actions.updateField('flow', 'Committed flow')
  await expect(runtime.rerender().actions.save()).resolves.toEqual(persisted)
  expect(runtime.rerender().state.draft).toEqual(persisted)
  expect(runtime.rerender().state.isDirty).toBe(false)
})
