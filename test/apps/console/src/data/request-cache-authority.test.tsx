import { QueryClientProvider } from '@tanstack/react-query'
import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import type { Request } from '@moc/types/requests'
import { queryClient } from '../../../../../apps/console/src/lib/query-client'
import { clearCurrentWorkspaceCache, setCurrentWorkspaceIdMirror } from '../../../../../apps/console/src/data/current-workspace'
import { invalidateWorkspaceResource, setWorkspaceDetailData, workspaceResourceKey } from '../../../../../apps/console/src/data/workspace-resource-cache'
import { createRequestRecordsReader } from '../../../../../apps/console/src/data/request-query-cache'

let workspaceId = 'workspace-a'
vi.mock('../../../../../apps/console/src/lib/workspace-context', () => ({ useWorkspace: () => ({ currentWorkspaceId: workspaceId }) }))
vi.mock('../../../../../apps/console/src/data/fetch-request-categories', () => ({ fetchRequestCategories: async () => [] }))
const { RequestsProvider, useRequests } = await import('../../../../../apps/console/src/features/requests/request-provider')

function request(status: Request['status'], updatedAt: string): Request {
  return { id: 'request-a', title: `${status} at ${updatedAt}`, status, updatedAt, createdAt: '2026-01-01T00:00:00Z', category: 'event', dueDate: '2027-01-01', requestedBy: 'Alex', who: '', what: '', when: '', where: '', why: '', how: '' }
}

function readRequests(): ReturnType<typeof useRequests> {
  let result: ReturnType<typeof useRequests> | undefined
  function Probe() { result = useRequests(); return null }
  renderToStaticMarkup(<QueryClientProvider client={queryClient}><MemoryRouter><RequestsProvider><Probe /></RequestsProvider></MemoryRouter></QueryClientProvider>)
  if (!result) throw new Error('Requests provider did not render')
  return result
}

function seed(active: Request[], archived: Request[]): void {
  queryClient.setQueryData(workspaceResourceKey(workspaceId, 'requests:active'), active)
  queryClient.setQueryData(workspaceResourceKey(workspaceId, 'requests:archived'), archived)
}

beforeEach(() => { clearCurrentWorkspaceCache(); workspaceId = 'workspace-a'; setCurrentWorkspaceIdMirror(workspaceId) })
afterEach(clearCurrentWorkspaceCache)

test.each([
  ['not_started', '2026-11-18T12:00:00.123457Z', '2026-11-18T12:00:00.123456Z'],
  ['archived', '2026-11-18T10:00:00Z', '2026-11-18T12:00:00Z'],
] as const)('normal partition reads choose the latest server version (%s)', (status, activeVersion, archivedVersion) => {
  const active = request('not_started', activeVersion)
  const archived = request('archived', archivedVersion)
  seed([active], [archived])
  const result = readRequests()
  expect(result.state.allRequests).toEqual([status === 'archived' ? archived : active])
  expect(result.state.activeRequests).toHaveLength(status === 'archived' ? 0 : 1)
  expect(result.state.archivedRequests).toHaveLength(status === 'archived' ? 1 : 0)
})

test('a late save cannot reverse an archive mutation in either partition or detail', () => {
  const saved = request('not_started', '2026-11-18T10:00:00Z')
  const archived = request('archived', '2026-11-18T12:00:00Z')
  seed([saved], [])
  const { actions } = readRequests()
  actions.syncRequest(archived)
  actions.syncRequest(saved)
  expect(readRequests().state.activeRequests).toEqual([])
  expect(readRequests().state.archivedRequests).toEqual([archived])
  expect(queryClient.getQueryData([...workspaceResourceKey(workspaceId, 'requests'), 'detail', saved.id])).toEqual(archived)
})

test('a late save and stale partition refresh cannot restore a deleted request', () => {
  const saved = request('not_started', '2026-11-18T10:00:00Z')
  seed([saved], [])
  const { actions } = readRequests()
  actions.removeRequest(saved.id)
  actions.syncRequest(saved)
  seed([saved], [])
  expect(readRequests().state.allRequests).toEqual([])
  expect(queryClient.getQueryData([...workspaceResourceKey(workspaceId, 'requests'), 'detail', saved.id])).toBeNull()
})

test('newer authoritative details reconcile normal list reads without affecting another workspace', () => {
  const saved = request('not_started', '2026-11-18T10:00:00Z')
  const archived = request('archived', '2026-11-18T12:00:00Z')
  seed([saved], [])
  setWorkspaceDetailData(workspaceId, 'requests', saved.id, archived)
  expect(readRequests().state.archivedRequests).toEqual([archived])
  workspaceId = 'workspace-b'
  setCurrentWorkspaceIdMirror(workspaceId)
  seed([saved], [])
  expect(readRequests().state.activeRequests).toEqual([saved])
})

test('old provider actions cannot repopulate a new workspace generation', () => {
  const saved = request('not_started', '2026-11-18T10:00:00Z')
  seed([saved], [])
  const { actions } = readRequests()
  clearCurrentWorkspaceCache()
  setCurrentWorkspaceIdMirror(workspaceId)
  actions.syncRequest(saved)
  expect(queryClient.getQueryData(workspaceResourceKey(workspaceId, 'requests:active'))).toBeUndefined()
})

test('an invalidated equal-version optimistic detail loses authority to a refreshed server partition', () => {
  const saved = request('not_started', '2026-11-18T10:00:00Z')
  seed([saved], [])
  readRequests().actions.syncRequest({ ...saved, status: 'in_progress' })
  invalidateWorkspaceResource(workspaceId, 'requests')
  seed([saved], [])
  expect(readRequests().state.requestsById[saved.id]).toEqual(saved)
})

test('detail hydration with identical values preserves the external store snapshot identity', () => {
  const saved = request('not_started', '2026-11-18T10:00:00Z')
  seed([saved], [])
  const read = createRequestRecordsReader(queryClient, workspaceId, [saved], [])
  const before = read()
  setWorkspaceDetailData(workspaceId, 'requests', saved.id, { ...saved })
  expect(read()).toBe(before)
  setWorkspaceDetailData(workspaceId, 'requests', saved.id, { ...saved, title: 'Changed title', updatedAt: '2026-11-18T11:00:00Z' })
  expect(read()).not.toBe(before)
})
