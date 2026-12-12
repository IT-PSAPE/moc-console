import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { QueryClientProvider, QueryObserver } from '@tanstack/react-query'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { deferred, settle } from '../../../../helpers/async'
import { queryClient } from '../../../../../apps/console/src/lib/query-client'
import { clearWorkspaceResources, workspaceResourceKey } from '../../../../../apps/console/src/data/workspace-resource-cache'
import type { ResolvedAssignee } from '../../../../../apps/console/src/data/fetch-assignees'

let workspaceId = 'a'
let generation = 0
let gate = deferred<void>()
const member = { id: 'member', name: 'Alex', surname: 'Editor', email: 'a@example.test' } as ResolvedAssignee
const server = new Map<string, Record<string, ResolvedAssignee[]>>()
const add = vi.fn(async (_item: string, _member: string, workspace: string) => { await gate.promise; server.set(workspace, { item: [member] }); return true })
const remove = vi.fn(async (_item: string, _member: string, workspace: string) => { await gate.promise; server.set(workspace, {}); })
const read = vi.fn(async (_checklist: string, workspace: string) => server.get(workspace) ?? {})
const toast = vi.fn()
vi.mock('../../../../../apps/console/src/lib/moc-client', () => ({ moc: { checklists: { addAssignee: add, removeAssignee: remove }, users: { checklistAssignees: read } } }))
vi.mock('../../../../../apps/console/src/data/current-workspace', () => ({ getCurrentWorkspaceId: async () => workspaceId, getCurrentWorkspaceGeneration: () => generation }))
vi.mock('../../../../../apps/console/src/data/notify-assignment', () => ({ notifyChecklistItemAssignment: vi.fn() }))
vi.mock('../../../../../apps/console/src/lib/workspace-context', () => ({ useWorkspace: () => ({ currentWorkspaceId: workspaceId, role: { can_read: true, can_create: true, can_delete: true } }) }))
vi.mock('@moc/ui/components/feedback/feedback-provider', () => ({ useFeedback: () => ({ toast }) }))
const { useChecklistAssignees } = await import('../../../../../apps/console/src/features/checklists/use-checklist-assignees')
const { fetchAssigneesByChecklistId } = await import('../../../../../apps/console/src/data/fetch-assignees')
const key = workspaceResourceKey('a', 'checklist-assignees:run')
function view() {
  let result: ReturnType<typeof useChecklistAssignees> | null = null
  function Probe() { result = useChecklistAssignees('run'); return null }
  renderToStaticMarkup(createElement(QueryClientProvider, { client: queryClient }, createElement(Probe)))
  if (!result) throw new Error('Checklist assignee hook did not render')
  return result as ReturnType<typeof useChecklistAssignees>
}
beforeEach(() => { workspaceId = 'a'; generation = 0; gate = deferred<void>(); server.clear(); vi.clearAllMocks() })
afterEach(clearWorkspaceResources)

test('a pending member is locked and a late failure preserves another confirmed assignment', async () => {
  queryClient.setQueryData(key, new Map())
  const second = { ...member, id: 'second', name: 'Taylor' }
  add.mockImplementationOnce(async () => { await gate.promise; throw new Error('First assignment failed') })
  add.mockResolvedValueOnce(true)
  const { actions } = view()
  const pending = actions.add('item', member)
  await actions.add('item', member)
  await actions.remove('item', member.id)
  await actions.add('item', second)
  expect(add).toHaveBeenCalledTimes(2)
  expect(remove).not.toHaveBeenCalled()
  expect(view().state.assigneesMap.get('item')).toEqual([second])
  gate.resolve()
  await pending
  expect(toast).toHaveBeenCalledWith(expect.objectContaining({ title: "Couldn't add assignee" }))
  expect(view().state.assigneesMap.get('item')).toEqual([second])
})

test.each(['add', 'remove'] as const)('a captured %s invalidates inactive A and return displays actual assignees, without touching B', async operation => {
  const initial = operation === 'add' ? {} : { item: [member] }
  server.set('a', initial)
  queryClient.setQueryData(key, new Map(Object.entries(initial)))
  const bKey = workspaceResourceKey('b', 'checklist-assignees:run')
  queryClient.setQueryData(bKey, new Map())
  const captured = view()
  const pending = operation === 'add' ? captured.actions.add('item', member) : captured.actions.remove('item', member.id)
  await settle()
  workspaceId = 'b'; generation += 1
  view()
  gate.resolve()
  await pending
  expect(queryClient.getQueryState(key)?.isInvalidated).toBe(true)
  expect(queryClient.getQueryState(bKey)?.isInvalidated).toBe(false)
  workspaceId = 'a'; generation += 1
  const observer = new QueryObserver(queryClient, { queryKey: key, queryFn: () => fetchAssigneesByChecklistId('run'), staleTime: 60_000 })
  const stop = observer.subscribe(() => undefined)
  await settle()
  expect(view().state.assigneesMap.get('item') ?? []).toEqual(operation === 'add' ? [member] : [])
  expect(toast).not.toHaveBeenCalled()
  stop()
})

test('a failed old workspace mutation invalidates its authority without feedback in the new workspace', async () => {
  queryClient.setQueryData(key, new Map())
  add.mockImplementationOnce(async () => { await gate.promise; throw new Error('Late assignment failure') })
  const captured = view()
  const pending = captured.actions.add('item', member)
  await settle()
  workspaceId = 'b'; generation += 1
  view()
  gate.resolve()
  await pending
  expect(queryClient.getQueryState(key)?.isInvalidated).toBe(true)
  expect(toast).not.toHaveBeenCalled()
})

test('old authenticated session settlement cannot invalidate or replace a new session cache', async () => {
  queryClient.setQueryData(key, new Map())
  const pending = view().actions.add('item', member)
  await settle()
  clearWorkspaceResources()
  const replacement = new Map([['new-session-item', [member]]])
  queryClient.setQueryData(key, replacement)
  gate.resolve()
  await pending
  expect(queryClient.getQueryData(key)).toEqual(replacement)
  expect(queryClient.getQueryState(key)?.isInvalidated).toBe(false)
  expect(toast).not.toHaveBeenCalled()
})

test('a captured assignee query reads its own workspace even while a different workspace is selected', async () => {
  workspaceId = 'b'
  server.set('a', { item: [member] })
  expect(await fetchAssigneesByChecklistId('run', 'a')).toEqual(new Map([['item', [member]]]))
  expect(read).toHaveBeenCalledWith('run', 'a')
})
