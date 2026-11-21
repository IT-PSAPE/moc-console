import { QueryClientProvider, QueryObserver } from '@tanstack/react-query'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import type { Request } from '@moc/types/requests'
import { settle } from '../../../../helpers/async'
import { queryClient } from '../../../../../apps/console/src/lib/query-client'
import { clearWorkspaceResources, workspaceResourceKey } from '../../../../../apps/console/src/data/workspace-resource-cache'

let workspaceId = 'workspace-a'
const assignedIds = new Set<string>()
const addAssignee = vi.fn(async () => { assignedIds.add('request'); return true })
const removeAssignee = vi.fn(async () => { assignedIds.delete('request') })
const listAssignedIds = vi.fn(async () => [...assignedIds])
vi.mock('../../../../../apps/console/src/lib/moc-client', () => ({ moc: { requests: { addAssignee, removeAssignee, listAssignedIds } } }))
vi.mock('../../../../../apps/console/src/data/current-workspace', () => ({ getCurrentWorkspaceId: async () => workspaceId, getCurrentWorkspaceGeneration: () => 0 }))
vi.mock('../../../../../apps/console/src/data/notify-assignment', () => ({ notifyRequestAssignment: vi.fn() }))
vi.mock('../../../../../apps/console/src/lib/workspace-context', () => ({ useWorkspace: () => ({ currentWorkspaceId: workspaceId }) }))
vi.mock('../../../../../apps/console/src/lib/auth-context', () => ({ useAuth: () => ({ user: { id: 'member' } }) }))
const { addRequestAssignee, removeRequestAssignee } = await import('../../../../../apps/console/src/data/mutate-requests')
const { fetchAssignedRequestIds } = await import('../../../../../apps/console/src/data/fetch-assigned-request-ids')
const { useRequestWorkView } = await import('../../../../../apps/console/src/features/requests/use-request-work-view')
const request: Request = { id: 'request', title: 'Assigned request', status: 'not_started', updatedAt: '2026-11-18T10:00:00Z', createdAt: '2026-01-01T00:00:00Z', category: 'event', dueDate: '2027-01-01', requestedBy: 'Alex', who: '', what: '', when: '', where: '', why: '', how: '' }

function assignedView(): Request[] {
  let requests: Request[] = []
  function Probe() { requests = useRequestWorkView([request]).state.visibleRequests; return null }
  renderToStaticMarkup(createElement(QueryClientProvider, { client: queryClient }, createElement(MemoryRouter, { initialEntries: ['/?workView=assigned'] }, createElement(Probe))))
  return requests
}

beforeEach(() => { workspaceId = 'workspace-a'; assignedIds.clear(); vi.clearAllMocks() })
afterEach(clearWorkspaceResources)

test('add and remove refresh an already mounted Assigned view only in the affected workspace and member', async () => {
  const key = workspaceResourceKey(workspaceId, 'requests:assigned:member')
  const otherMember = workspaceResourceKey(workspaceId, 'requests:assigned:other')
  const otherWorkspace = workspaceResourceKey('workspace-b', 'requests:assigned:member')
  queryClient.setQueryData(key, [])
  queryClient.setQueryData(otherMember, [])
  queryClient.setQueryData(otherWorkspace, [])
  const fetcher = vi.fn(() => fetchAssignedRequestIds('workspace-a'))
  const observer = new QueryObserver<string[]>(queryClient, { queryKey: key, queryFn: fetcher, staleTime: 60_000 })
  const stop = observer.subscribe(() => undefined)
  expect(assignedView()).toEqual([])
  await addRequestAssignee('request', 'member', '')
  await settle()
  expect(observer.getCurrentResult().data).toEqual(['request'])
  expect(assignedView()).toEqual([request])
  await removeRequestAssignee('request', 'member')
  await settle()
  expect(observer.getCurrentResult().data).toEqual([])
  expect(assignedView()).toEqual([])
  expect(listAssignedIds).toHaveBeenCalledTimes(2)
  expect(queryClient.getQueryState(otherMember)?.isInvalidated).toBe(false)
  expect(queryClient.getQueryState(otherWorkspace)?.isInvalidated).toBe(false)
  stop()
})
