import * as React from 'react'
import { beforeEach, expect, test, vi } from 'vitest'
import type { Request } from '@moc/types/requests'
import { MocApiError } from '@moc/sdk/error'
import { HookRuntime, createMockReactModule } from '../../../../broadcast/src/features/test-hook-runtime'

const archiveRequest = vi.fn()
const unarchiveRequest = vi.fn()
const deleteRequest = vi.fn()
const fetchRequestById = vi.fn()
const role = { can_update: true, can_delete: true }
const save = vi.fn<() => Promise<void>>()
const discard = vi.fn()
const reset = vi.fn()
const notifications = new Map<string, { title: string; variant: string }>()
let nextId = 0
const toast = vi.fn((options: { title: string; variant: string }) => {
  const id = String(++nextId)
  notifications.set(id, options)
  return id
})
const dismissToast = vi.fn((id: string) => { notifications.delete(id) })
vi.doMock('react', () => ({ ...React, ...createMockReactModule() }))
vi.doMock('react-router-dom', () => ({ useNavigate: () => vi.fn(), useBlocker: vi.fn() }))
vi.doMock('@moc/ui/components/feedback/feedback-provider', () => ({ useFeedback: () => ({ toast, dismissToast }) }))
vi.doMock('../../../../../../apps/console/src/lib/workspace-context', () => ({ useWorkspace: () => ({ currentWorkspaceId: 'workspace', role }) }))
vi.doMock('../../../../../../apps/console/src/data/mutate-requests', () => ({ archiveRequest, unarchiveRequest, deleteRequest }))
vi.doMock('../../../../../../apps/console/src/data/fetch-requests', () => ({ fetchRequestById }))
vi.doMock('../../../../../../apps/console/src/features/requests/use-request-store', () => ({ useRequestStore: (value: Request) => ({ state: { draft: value, original: value, isDirty: false, hasConflicts: false, conflicts: [] }, actions: { save, discard, reset, resolveConflict: vi.fn() } }) }))
vi.doMock('../../../../../../apps/console/src/features/requests/request-provider', () => ({ useRequests: () => ({ state: { requestCategories: [] }, actions: { removeRequest: vi.fn() } }) }))
vi.doMock('../../../../../../apps/console/src/features/requests/use-request-assignees', () => ({ useRequestAssignees: () => ({ state: { assignees: [], label: '', isLoading: false }, actions: { addMember: vi.fn(), removeMember: vi.fn() } }) }))
const { useRequestDetail } = await import('../../../../../../apps/console/src/features/requests/use-request-detail')

const request: Request = {
  id: 'request', title: 'Test request', status: 'not_started', category: 'event', createdAt: '2026-01-01T00:00:00Z',
  updatedAt: '2026-01-01T00:00:00Z', dueDate: '2027-01-01T00:00:00Z', requestedBy: 'Requester',
  who: 'Team', what: 'Prepare', when: 'Tomorrow', where: 'Hall', why: 'Service', how: 'Setup',
}

beforeEach(() => {
  vi.clearAllMocks()
  role.can_update = true
  role.can_delete = true
  notifications.clear()
  nextId = 0
  role.can_update = true
  role.can_delete = true
})

test('Request failures remain inline and successful retry clears them without dismissing other feedback', async () => {
  const unrelated = toast({ title: 'Other feature failed', variant: 'error' })
  save.mockRejectedValueOnce(new Error('First failure')).mockRejectedValueOnce(new Error('Still offline')).mockResolvedValueOnce()
  const runtime = new HookRuntime(() => useRequestDetail({ request, syncRequest: vi.fn() }))
  const detail = runtime.render()
  expect(await detail.actions.handleSave()).toBe(false)
  expect(runtime.rerender().saveError).toMatchObject({ title: 'Failed to save request', description: 'First failure' })
  expect(notifications.size).toBe(1)
  expect(await detail.actions.handleSave()).toBe(false)
  expect(runtime.rerender().saveError?.description).toBe('Still offline')
  expect(notifications.size).toBe(1)
  await detail.actions.handleSave()
  expect(runtime.rerender().saveError).toBeNull()
  expect([...notifications.values()].map(notification => notification.title)).toEqual(['Other feature failed', 'Request saved'])
  expect(notifications.has(unrelated)).toBe(true)
})

test('discarding the request clears inline save errors and delegates to the store', async () => {
  save.mockRejectedValueOnce(new Error('Offline'))
  const runtime = new HookRuntime(() => useRequestDetail({ request, syncRequest: vi.fn() }))
  await runtime.render().actions.handleSave()
  expect(runtime.rerender().saveError).not.toBeNull()
  runtime.rerender().actions.discard()
  expect(runtime.rerender().saveError).toBeNull()
  expect(discard).toHaveBeenCalledOnce()
  runtime.unmount()
  expect(notifications.size).toBe(0)
})

test('a late save failure cannot create feedback after its request closes', async () => {
  let fail: (error: Error) => void = () => undefined
  save.mockReturnValueOnce(new Promise<void>((_resolve, reject) => { fail = reject }))
  const runtime = new HookRuntime(() => useRequestDetail({ request, syncRequest: vi.fn() }))
  const saving = runtime.render().actions.handleSave()
  runtime.unmount()
  fail(new Error('Late failure'))
  expect(await saving).toBe(false)
  expect(notifications.size).toBe(0)
})


test('archive and delete cannot race an already started request save', async () => {
  let resolveSave: () => void = () => undefined
  save.mockReturnValueOnce(new Promise<void>((resolve) => { resolveSave = resolve }))
  const runtime = new HookRuntime(() => useRequestDetail({ request, syncRequest: vi.fn() }))
  runtime.render().actions.openDeleteModal()
  const { actions, deleteDialog } = runtime.rerender()
  const saving = actions.handleSave()
  await actions.handleArchiveToggle()
  await deleteDialog.onConfirm()
  expect(archiveRequest).not.toHaveBeenCalled()
  expect(deleteRequest).not.toHaveBeenCalled()
  resolveSave()
  await saving
  runtime.unmount()
})

test('an open confirmation uses the displayed version and refresh requires opening Delete again', async () => {
  const renamed = { ...request, title: 'Renamed elsewhere', updatedAt: '2026-01-01T00:00:00.000001Z' }
  const thirdVersion = { ...renamed, title: 'Renamed again', updatedAt: '2026-01-01T00:00:00.000002Z' }
  const syncRequest = vi.fn()
  const runtime = new HookRuntime(useRequestDetail)
  deleteRequest.mockRejectedValueOnce(new MocApiError('Changed elsewhere', { status: 409, code: 'stale_delete' })).mockResolvedValueOnce(undefined)
  fetchRequestById.mockResolvedValueOnce(thirdVersion)

  runtime.render({ request, syncRequest }).actions.openDeleteModal()
  const live = runtime.render({ request: renamed, syncRequest })
  await live.deleteDialog.onConfirm()
  expect(deleteRequest).toHaveBeenCalledExactlyOnceWith(request.id, request.updatedAt, 'workspace')

  const conflict = runtime.rerender().deleteDialog
  expect(conflict).toMatchObject({ errorText: 'Changed elsewhere', confirmLabel: 'Refresh details' })
  await conflict.onConfirm()
  expect(runtime.rerender().deleteDialog.open).toBe(false)
  expect(syncRequest).toHaveBeenCalledExactlyOnceWith(thirdVersion)
  expect(deleteRequest).toHaveBeenCalledTimes(1)

  runtime.render({ request: thirdVersion, syncRequest }).actions.openDeleteModal()
  await runtime.rerender().deleteDialog.onConfirm()
  expect(deleteRequest).toHaveBeenLastCalledWith(request.id, thirdVersion.updatedAt, 'workspace')
  runtime.unmount()
})

test('a denied delete keeps its inline error and disables confirmation', async () => {
  const syncRequest = vi.fn()
  const runtime = new HookRuntime(useRequestDetail)
  deleteRequest.mockRejectedValueOnce(new MocApiError('You no longer have permission.', { status: 403, code: 'forbidden' }))
  runtime.render({ request, syncRequest }).actions.openDeleteModal()
  await runtime.rerender().deleteDialog.onConfirm()

  const denied = runtime.rerender().deleteDialog
  expect(denied).toMatchObject({ open: true, errorText: 'You no longer have permission.', confirmDisabled: true })
  await denied.onConfirm()
  expect(deleteRequest).toHaveBeenCalledTimes(1)
  expect(fetchRequestById).not.toHaveBeenCalled()
  runtime.unmount()
})

test('stale archive reads the latest status without retrying or closing the request', async () => {
  const original = { ...request, updatedAt: '2026-11-18T08:12:34.123456Z' }
  const archived: Request = { ...original, status: 'archived', updatedAt: '2026-11-18T08:12:34.123457Z' }
  const syncRequest = vi.fn()
  const onArchiveChanged = vi.fn()
  archiveRequest.mockRejectedValueOnce(new MocApiError('Changed elsewhere', { status: 409, code: 'stale_request' }))
  fetchRequestById.mockResolvedValueOnce(archived)
  const runtime = new HookRuntime(useRequestDetail)
  await runtime.render({ request: original, syncRequest, onArchiveChanged }).actions.handleArchiveToggle()
  expect(archiveRequest).toHaveBeenCalledExactlyOnceWith(original.id, original.updatedAt)
  expect(fetchRequestById).toHaveBeenCalledExactlyOnceWith(original.id, 'workspace')
  expect(reset).toHaveBeenCalledExactlyOnceWith(archived)
  expect(syncRequest).toHaveBeenCalledExactlyOnceWith(archived)
  expect(onArchiveChanged).not.toHaveBeenCalled()
  expect(notifications.values().next().value).toMatchObject({ title: 'Failed to update request', description: 'Changed elsewhere' })

  const reopened: Request = { ...archived, status: 'not_started', updatedAt: '2026-11-18T08:12:34.123458Z' }
  unarchiveRequest.mockResolvedValueOnce(reopened)
  await runtime.render({ request: archived, syncRequest, onArchiveChanged }).actions.handleArchiveToggle()
  expect(unarchiveRequest).toHaveBeenCalledExactlyOnceWith(archived.id, archived.updatedAt)
  expect(onArchiveChanged).toHaveBeenCalledOnce()
  runtime.unmount()
})

test('viewer actions cannot prepare or send request mutations', async () => {
  role.can_update = false
  role.can_delete = false
  const runtime = new HookRuntime(() => useRequestDetail({ request, syncRequest: vi.fn() }))
  const detail = runtime.render()
  expect(detail.meta.canEdit).toBe(false)
  expect(detail.meta.canDelete).toBe(false)
  expect(await detail.actions.handleSave()).toBe(false)
  await detail.actions.handleArchiveToggle()
  detail.actions.openDeleteModal()
  expect(runtime.rerender().deleteDialog.open).toBe(false)
  await runtime.rerender().deleteDialog.onConfirm()
  expect(save).not.toHaveBeenCalled()
  expect(archiveRequest).not.toHaveBeenCalled()
  expect(deleteRequest).not.toHaveBeenCalled()
  runtime.unmount()
})
