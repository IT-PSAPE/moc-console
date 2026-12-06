import { deferred, settle } from '../../../../helpers/async'
import type { WorkspaceDirectory } from '../../../../../apps/console/src/data/fetch-workspaces'
import type { Role } from '@moc/types/requests/assignee'
import { MocApiError } from '@moc/sdk/error'
import * as React from 'react'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { createMockReactModule, HookRuntime } from '../../../broadcast/src/features/test-hook-runtime'

const fetchWorkspaceDirectory = vi.fn<() => Promise<WorkspaceDirectory>>()
const navigate = vi.fn()
vi.doMock('react', () => ({ ...React, ...createMockReactModule() }))
vi.doMock('react-router-dom', () => ({ useNavigate: () => navigate }))
vi.doMock('../../../../../apps/console/src/lib/auth-context', () => ({ useAuth: () => ({ user: { id: 'alice' } }) }))
vi.doMock('../../../../../apps/console/src/data/fetch-workspaces', () => ({ fetchWorkspaceDirectory }))

const { WorkspaceProvider } = await import('../../../../../apps/console/src/lib/workspace-context')
const { clearCurrentWorkspaceCache, getCurrentWorkspaceGeneration } = await import('../../../../../apps/console/src/data/current-workspace')
const { queryClient } = await import('../../../../../apps/console/src/lib/query-client')
const { observeWorkspaceRequest } = await import('../../../../../apps/console/src/lib/workspace-permission-failure')
const { captureWorkspaceCacheScope, isCurrentWorkspaceCacheScope } = await import('../../../../../apps/console/src/data/workspace-cache-scope')
const { setWorkspaceResourceData, workspaceResourceKey } = await import('../../../../../apps/console/src/data/workspace-resource-cache')
type WorkspaceValue = ReturnType<typeof import('../../../../../apps/console/src/lib/workspace-context').useWorkspace>
const editor: Role = { id: 'editor', name: 'Editor', can_read: true, can_create: true, can_update: true, can_delete: true, can_manage_roles: false }
const viewer: Role = { ...editor, id: 'viewer', name: 'Viewer', can_create: false, can_update: false, can_delete: false }
const directory: WorkspaceDirectory = {
  workspaces: [{ id: 'workspace-a', name: 'A', slug: 'a', description: null }],
  memberships: [{ userId: 'alice', workspaceId: 'workspace-a', role: editor }],
}

const secondWorkspace: WorkspaceDirectory = {
  workspaces: [{ id: 'workspace-b', name: 'B', slug: 'b', description: null }],
  memberships: [{ userId: 'alice', workspaceId: 'workspace-b', role: viewer }],
}
const bothWorkspaces: WorkspaceDirectory = {
  workspaces: [...directory.workspaces, ...secondWorkspace.workspaces],
  memberships: [...directory.memberships, ...secondWorkspace.memberships],
}

beforeEach(() => { clearCurrentWorkspaceCache(); vi.clearAllMocks() })
afterEach(() => { vi.unstubAllGlobals() })

test('does not restore the workspace mirror after the provider unmounts', async () => {
  const pending = deferred<WorkspaceDirectory>()
  fetchWorkspaceDirectory.mockReturnValueOnce(pending.promise)
  const runtime = new HookRuntime(WorkspaceProvider)
  runtime.render({ children: null })
  runtime.unmount()
  clearCurrentWorkspaceCache()
  const generation = getCurrentWorkspaceGeneration()
  pending.resolve(directory)
  await settle()

  expect(getCurrentWorkspaceGeneration()).toBe(generation)
})

test('an older directory response cannot replace refreshed workspace access', async () => {
  const pending = deferred<WorkspaceDirectory>()
  fetchWorkspaceDirectory.mockReturnValueOnce(pending.promise).mockResolvedValueOnce({ workspaces: [], memberships: [] })
  const runtime = new HookRuntime(WorkspaceProvider)
  runtime.render({ children: null })
  const value = runtime.rerender().props.value as WorkspaceValue
  await value.refresh()
  pending.resolve(directory)
  await settle()
  const refreshed = runtime.rerender().props.value as WorkspaceValue

  expect(refreshed.workspaces).toEqual([])
  expect(refreshed.currentWorkspaceId).toBeNull()
  expect(refreshed.loading).toBe(false)
  runtime.unmount()
})


test('keeps workspace request failures distinct from missing membership and recovers on retry', async () => {
  const failure = new Error('Origin not allowed')
  fetchWorkspaceDirectory.mockRejectedValueOnce(failure).mockResolvedValueOnce(directory)
  const runtime = new HookRuntime(WorkspaceProvider)
  runtime.render({ children: null })
  await settle()
  const failed = runtime.rerender().props.value as WorkspaceValue

  expect(failed.error).toBe(failure)
  expect(failed.currentWorkspaceId).toBeNull()
  expect(failed.loading).toBe(false)

  await failed.refresh()
  const recovered = runtime.rerender().props.value as WorkspaceValue
  expect(recovered.error).toBeNull()
  expect(recovered.currentWorkspaceId).toBe('workspace-a')
  expect(recovered.workspaces).toEqual(directory.workspaces)
  runtime.unmount()
})


test('defers workspace state, mirror, storage, navigation and feedback until editor approval', async () => {
  fetchWorkspaceDirectory.mockResolvedValueOnce(bothWorkspaces)
  const runtime = new HookRuntime(WorkspaceProvider)
  runtime.render({ children: null })
  await settle()
  let value = runtime.rerender().props.value as WorkspaceValue
  const readAccessRevision = value.readAccessRevision
  let continuation: (() => void) | undefined
  value.registerNavigationGuard((next) => { continuation = next })
  const before = getCurrentWorkspaceGeneration()
  const onSwitch = vi.fn()
  value.setCurrentWorkspaceId('workspace-b', onSwitch)
  value = runtime.rerender().props.value as WorkspaceValue
  expect(value.currentWorkspaceId).toBe('workspace-a')
  expect(getCurrentWorkspaceGeneration()).toBe(before)
  expect(navigate).not.toHaveBeenCalled()
  expect(onSwitch).not.toHaveBeenCalled()
  continuation?.()
  continuation?.()
  value = runtime.rerender().props.value as WorkspaceValue
  expect(value.currentWorkspaceId).toBe('workspace-b')
  expect(value.readAccessRevision).toBe(readAccessRevision)
  expect(navigate).toHaveBeenCalledOnce()
  expect(onSwitch).toHaveBeenCalledExactlyOnceWith(secondWorkspace.workspaces[0])
  runtime.unmount()
})

test('focus revalidates the role without dropping a usable snapshot on a temporary directory error', async () => {
  const window = new EventTarget()
  vi.stubGlobal('window', window)
  fetchWorkspaceDirectory.mockResolvedValueOnce(directory)
    .mockRejectedValueOnce(new Error('Directory unavailable'))
    .mockResolvedValueOnce({ ...directory, memberships: [{ ...directory.memberships[0], role: viewer }] })
  const runtime = new HookRuntime(WorkspaceProvider)
  runtime.render({ children: null })
  await settle()
  const key = workspaceResourceKey('workspace-a', 'requests')
  queryClient.setQueryData(key, ['readable content'])

  window.dispatchEvent(new Event('focus'))
  await settle()
  expect(runtime.rerender().props.value).toMatchObject({ currentWorkspaceId: 'workspace-a', role: editor, error: null, loading: false })

  window.dispatchEvent(new Event('focus'))
  await settle()
  expect(runtime.rerender().props.value).toMatchObject({ currentWorkspaceId: 'workspace-a', role: viewer, error: null, loading: false })
  expect(queryClient.getQueryData(key)).toEqual(['readable content'])
  runtime.unmount()
})

test('a write denial is scoped to its workspace and prompts a fresh directory lookup', async () => {
  fetchWorkspaceDirectory.mockResolvedValueOnce(bothWorkspaces)
    .mockResolvedValueOnce({ ...bothWorkspaces, memberships: [{ ...directory.memberships[0], role: viewer }, ...secondWorkspace.memberships] })
  const runtime = new HookRuntime(WorkspaceProvider)
  runtime.render({ children: null })
  await settle()
  const key = workspaceResourceKey('workspace-a', 'requests')
  queryClient.setQueryData(key, ['readable content'])
  const report = observeWorkspaceRequest('workspace-a')

  report(new MocApiError('Insufficient permission', { status: 403, code: 'forbidden', details: { deniedWorkspacePermission: 'can_update' } }))
  expect(runtime.rerender().props.value).toMatchObject({ currentWorkspaceId: 'workspace-a', role: { can_read: true, can_update: false } })
  await settle()

  expect(fetchWorkspaceDirectory).toHaveBeenCalledTimes(2)
  expect(runtime.rerender().props.value).toMatchObject({ currentWorkspaceId: 'workspace-a', role: viewer, readAccessRevision: 0 })
  expect(queryClient.getQueryData(key)).toEqual(['readable content'])
  runtime.unmount()
})

test('confirmed membership loss immediately selects an available workspace, evicts private data and fences old settlements', async () => {
  const oldDirectory = deferred<WorkspaceDirectory>()
  const window = new EventTarget()
  vi.stubGlobal('window', window)
  fetchWorkspaceDirectory.mockResolvedValueOnce(bothWorkspaces).mockReturnValueOnce(oldDirectory.promise)
    .mockRejectedValueOnce(new Error('Directory unavailable')).mockResolvedValueOnce(bothWorkspaces)
  const runtime = new HookRuntime(WorkspaceProvider)
  runtime.render({ children: null, linkedWorkspaceId: 'workspace-a' })
  await settle()
  const sourceKey = workspaceResourceKey('workspace-a', 'requests')
  const otherKey = workspaceResourceKey('workspace-b', 'requests')
  const sourceDetailKey = [...sourceKey, 'detail', 'request']
  queryClient.setQueryData(sourceKey, ['private content'])
  queryClient.setQueryData(sourceDetailKey, 'private details')
  queryClient.setQueryData(otherKey, ['other workspace content'])
  const oldScope = captureWorkspaceCacheScope('workspace-a')
  const report = observeWorkspaceRequest('workspace-a')
  window.dispatchEvent(new Event('focus'))
  await settle()

  report(new MocApiError('Insufficient permission', { status: 403, code: 'forbidden', details: { deniedWorkspacePermission: 'membership' } }))

  const value = runtime.rerender().props.value as WorkspaceValue
  expect(value).toMatchObject({ currentWorkspaceId: 'workspace-b', linkedWorkspaceStatus: 'unavailable', role: viewer, readAccessRevision: 1 })
  expect(queryClient.getQueryData(sourceKey)).toBeUndefined()
  expect(queryClient.getQueryData(sourceDetailKey)).toBeUndefined()
  expect(queryClient.getQueryData(otherKey)).toEqual(['other workspace content'])
  setWorkspaceResourceData('workspace-a', 'requests', ['late confidential content'])
  expect(queryClient.getQueryData(sourceKey)).toBeUndefined()
  oldDirectory.resolve(bothWorkspaces)
  await settle()
  expect(runtime.rerender().props.value).toMatchObject({ currentWorkspaceId: 'workspace-b', linkedWorkspaceStatus: 'unavailable', error: null })

  await value.refresh()
  expect(runtime.rerender().props.value).toMatchObject({ readAccessRevision: 1 })
  expect(isCurrentWorkspaceCacheScope(oldScope)).toBe(false)
  expect(isCurrentWorkspaceCacheScope(captureWorkspaceCacheScope('workspace-a'))).toBe(true)
  expect(queryClient.getQueryData(sourceKey)).toBeUndefined()
  runtime.unmount()
})

test('focus drops cached data when a successful directory omits a workspace', async () => {
  const window = new EventTarget()
  vi.stubGlobal('window', window)
  fetchWorkspaceDirectory.mockResolvedValueOnce(bothWorkspaces).mockResolvedValueOnce(secondWorkspace)
  const runtime = new HookRuntime(WorkspaceProvider)
  runtime.render({ children: null })
  await settle()
  const key = workspaceResourceKey('workspace-a', 'requests')
  queryClient.setQueryData(key, ['private content'])
  window.dispatchEvent(new Event('focus'))
  await settle()

  expect(runtime.rerender().props.value).toMatchObject({ currentWorkspaceId: 'workspace-b', role: viewer, readAccessRevision: 1 })
  expect(queryClient.getQueryData(key)).toBeUndefined()
  runtime.unmount()
})

test('a delayed denial for the previous workspace evicts only that workspace', async () => {
  fetchWorkspaceDirectory.mockResolvedValueOnce(bothWorkspaces).mockResolvedValueOnce(secondWorkspace)
  const runtime = new HookRuntime(WorkspaceProvider)
  runtime.render({ children: null })
  await settle()
  const current = runtime.rerender().props.value as WorkspaceValue
  const oldRequest = observeWorkspaceRequest('workspace-a')
  const oldKey = workspaceResourceKey('workspace-a', 'requests')
  const activeKey = workspaceResourceKey('workspace-b', 'requests')
  queryClient.setQueryData(oldKey, ['old workspace'])
  queryClient.setQueryData(activeKey, ['active workspace'])
  current.setCurrentWorkspaceId('workspace-b')

  oldRequest(new MocApiError('Insufficient permission', { status: 403, code: 'forbidden', details: { deniedWorkspacePermission: 'can_read' } }))
  await settle()

  expect(runtime.rerender().props.value).toMatchObject({ currentWorkspaceId: 'workspace-b', role: viewer, readAccessRevision: current.readAccessRevision })
  expect(queryClient.getQueryData(oldKey)).toBeUndefined()
  expect(queryClient.getQueryData(activeKey)).toEqual(['active workspace'])
  runtime.unmount()
})

test('a permission response from a previous auth cache session cannot trigger revalidation', async () => {
  const report = observeWorkspaceRequest('workspace-a')
  clearCurrentWorkspaceCache()
  fetchWorkspaceDirectory.mockResolvedValueOnce(directory)
  const runtime = new HookRuntime(WorkspaceProvider)
  runtime.render({ children: null })
  await settle()
  report(new MocApiError('Insufficient permission', { status: 403, code: 'forbidden', details: { deniedWorkspacePermission: 'membership' } }))
  await settle()
  expect(runtime.rerender().props.value).toMatchObject({ currentWorkspaceId: 'workspace-a', role: editor })
  expect(fetchWorkspaceDirectory).toHaveBeenCalledTimes(1)
  runtime.unmount()
})
