import { QueryClientProvider, QueryObserver } from '@tanstack/react-query'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import type { Request } from '@moc/types/requests'
import type { ResolvedAssignee } from '../../../../../apps/console/src/data/fetch-assignees'
import type { RequestAssigneeIndex } from '../../../../../apps/console/src/data/fetch-request-assignees'
import { settle } from '../../../../helpers/async'
import { queryClient } from '../../../../../apps/console/src/lib/query-client'
import { captureWorkspaceCacheScope } from '../../../../../apps/console/src/data/workspace-cache-scope'
import { clearWorkspaceResources, workspaceResourceKey } from '../../../../../apps/console/src/data/workspace-resource-cache'

const workspaceId = 'workspace-a'
const request: Request = { id: 'request', title: 'Assigned request', status: 'not_started', updatedAt: '2026-11-18T10:00:00Z', createdAt: '2026-01-01T00:00:00Z', category: 'event', dueDate: '2027-01-01', requestedBy: 'Alex', who: '', what: '', when: '', where: '', why: '', how: '' }
const member = { id: 'member', name: 'Alex', surname: 'Reviewer', avatarUrl: null }
const resolvedMember = { ...member, email: 'alex@example.test', telegramChatId: null, currentDuty: null, statusMessage: null, duty: '' }
const otherMember = { ...member, id: 'someone-else' }
const indexKey = workspaceResourceKey(workspaceId, 'requests:assignees')
const detailKey = workspaceResourceKey(workspaceId, 'request-assignees:request')
const otherWorkspaceKey = workspaceResourceKey('workspace-b', 'requests:assignees')
let canCreate = false
let database: ResolvedAssignee[] = []
const addAssignee = vi.fn(async () => { database = [resolvedMember]; return true })
const removeAssignee = vi.fn(async () => { database = [] })
const requestAssignees = vi.fn(async () => database)
const notifyRequestAssignment = vi.fn()
vi.mock('../../../../../apps/console/src/lib/moc-client', () => ({ moc: { requests: { addAssignee, removeAssignee }, users: { requestAssignees } } }))
vi.mock('../../../../../apps/console/src/data/current-workspace', () => ({ getCurrentWorkspaceGeneration: () => 0 }))
vi.mock('../../../../../apps/console/src/data/notify-assignment', () => ({ notifyRequestAssignment }))
vi.mock('../../../../../apps/console/src/lib/workspace-context', () => ({ useWorkspace: () => ({ currentWorkspaceId: workspaceId, role: { can_read: true, can_create: canCreate } }) }))
vi.mock('../../../../../apps/console/src/lib/auth-context', () => ({ useAuth: () => ({ user: { id: member.id } }) }))
const { changeRequestAssignee } = await import('../../../../../apps/console/src/data/mutate-request-assignees')
const { useRequestWorkView } = await import('../../../../../apps/console/src/features/requests/use-request-work-view')

function visibleRequests(view: 'assigned' | 'unassigned', canAssign: boolean): Request[] {
  canCreate = canAssign
  let requests: Request[] = []
  function Probe() { requests = useRequestWorkView([request]).state.visibleRequests; return null }
  renderToStaticMarkup(createElement(QueryClientProvider, { client: queryClient }, createElement(MemoryRouter, { initialEntries: [`/?workView=${view}`] }, createElement(Probe))))
  return requests
}

function addMember() {
  return changeRequestAssignee(captureWorkspaceCacheScope(workspaceId), request.id, member.id, { kind: 'add', duty: '' })
}

beforeEach(() => {
  database = []
  vi.clearAllMocks()
  queryClient.setQueryData(detailKey, [])
  queryClient.setQueryData(indexKey, { another: [otherMember] })
  queryClient.setQueryData(otherWorkspaceKey, { request: [otherMember] })
})
afterEach(clearWorkspaceResources)

test('publishes confirmed assignments to Properties, rows, Mine and Unassigned despite an older in-flight index read', async () => {
  let finishIndexRead!: (data: RequestAssigneeIndex) => void
  const oldIndexRead = new Promise<RequestAssigneeIndex>((resolve) => { finishIndexRead = resolve })
  const observer = new QueryObserver(queryClient, { queryKey: indexKey, queryFn: () => oldIndexRead })
  const stop = observer.subscribe(() => undefined)
  expect(visibleRequests('assigned', false)).toEqual([])
  expect(visibleRequests('unassigned', true)).toEqual([request])

  await expect(addMember()).resolves.toEqual({ changed: true, member: resolvedMember })
  finishIndexRead({ another: [otherMember] })
  await settle()
  expect(queryClient.getQueryData(detailKey)).toEqual([resolvedMember])
  expect(observer.getCurrentResult().data).toEqual({ another: [otherMember], request: [member] })
  expect(visibleRequests('assigned', false)).toEqual([request])
  expect(visibleRequests('unassigned', true)).toEqual([])
  expect(notifyRequestAssignment).toHaveBeenCalledOnce()

  await expect(changeRequestAssignee(captureWorkspaceCacheScope(workspaceId), request.id, member.id, { kind: 'remove' })).resolves.toEqual({ changed: true, member: resolvedMember })
  expect(queryClient.getQueryData(detailKey)).toEqual([])
  expect(observer.getCurrentResult().data).toEqual({ another: [otherMember] })
  expect(visibleRequests('assigned', false)).toEqual([])
  expect(visibleRequests('unassigned', true)).toEqual([request])
  expect(queryClient.getQueryData(otherWorkspaceKey)).toEqual({ request: [otherMember] })
  stop()
})

test('reconciles a false write result and confirms success only if an actual assignment is present', async () => {
  addAssignee.mockResolvedValueOnce(false)
  await expect(addMember()).rejects.toThrow('did not appear')
  expect(visibleRequests('unassigned', true)).toEqual([request])
  expect(notifyRequestAssignment).not.toHaveBeenCalled()

  database = [resolvedMember, { ...resolvedMember, duty: 'Legacy duplicate' }]
  addAssignee.mockResolvedValueOnce(false)
  await expect(addMember()).resolves.toEqual({ changed: false, member: resolvedMember })
  expect(queryClient.getQueryData(detailKey)).toEqual([resolvedMember])
  expect(visibleRequests('assigned', false)).toEqual([request])
  expect(notifyRequestAssignment).not.toHaveBeenCalled()
})

test('preserves the last confirmed assignees and allows retry after failed writes and confirmation reads', async () => {
  addAssignee.mockRejectedValueOnce(new Error('Server unavailable'))
  await expect(addMember()).rejects.toThrow('Server unavailable')
  expect(queryClient.getQueryData(detailKey)).toEqual([])
  expect(queryClient.getQueryState(detailKey)?.isInvalidated).toBe(true)

  requestAssignees.mockRejectedValueOnce(new Error('Could not fetch assignees'))
  await expect(addMember()).rejects.toThrow('could not be verified')
  expect(queryClient.getQueryData(detailKey)).toEqual([])
  addAssignee.mockResolvedValueOnce(false)
  await expect(addMember()).resolves.toEqual({ changed: false, member: resolvedMember })
  expect(queryClient.getQueryData(detailKey)).toEqual([resolvedMember])
  expect(queryClient.getQueryData(indexKey)).toEqual({ another: [otherMember], request: [member] })
})
