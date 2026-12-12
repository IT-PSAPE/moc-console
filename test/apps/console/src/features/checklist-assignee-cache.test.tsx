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
let permissions = { can_read: true, can_create: true, can_update: true, can_delete: true }
let gate = deferred<void>()
const member = { id: 'member', name: 'Alex', surname: 'Editor', email: 'a@example.test' } as ResolvedAssignee
const server = new Map<string, Record<string, ResolvedAssignee[]>>()
const add = vi.fn(async (_item: string, _member: string, workspace: string) => { await gate.promise; server.set(workspace, { item: [member] }); return true })
const remove = vi.fn(async (_item: string, _member: string, workspace: string) => { await gate.promise; server.set(workspace, {}); })
const read = vi.fn(async (_checklist: string, workspace: string) => ({ items: server.get(workspace) ?? {}, members: [member] }))
const addMember = vi.fn()
const removeMember = vi.fn()
const clearAssignments = vi.fn(async () => [member.id])
const run = { id: 'run', kind: 'instance', name: 'Run', items: [{ id: 'item', label: 'Task', checked: true }], sections: [], createdAt: '2026-01-01T00:00:00Z', updatedAt: '2026-01-02T00:00:00Z' }
const resetRun = vi.fn(async () => ({ checklist: { ...run, updatedAt: '2026-01-03T00:00:00Z', items: [{ ...run.items[0], checked: false }] }, userIds: [member.id] }))
const finishUpdates = vi.fn(async () => undefined)
function cached(items: Record<string, ResolvedAssignee[]> = {}, members: ResolvedAssignee[] = []) {
  return { members, items: new Map(Object.entries(items)) }
}
const toast = vi.fn()
vi.mock('../../../../../apps/console/src/lib/moc-client', () => ({ moc: { checklists: { addAssignee: add, removeAssignee: remove, addMember, removeMember, clearAssignments, resetRun }, users: { checklistAssignees: read } } }))
vi.mock('../../../../../apps/console/src/data/current-workspace', () => ({ getCurrentWorkspaceId: async () => workspaceId, getCurrentWorkspaceGeneration: () => generation }))
vi.mock('../../../../../apps/console/src/data/notify-assignment', () => ({ notifyChecklistItemAssignment: vi.fn() }))
vi.mock('../../../../../apps/console/src/lib/workspace-context', () => ({ useWorkspace: () => ({ currentWorkspaceId: workspaceId, role: permissions }) }))
vi.mock('@moc/ui/components/feedback/feedback-provider', () => ({ useFeedback: () => ({ toast }) }))
const { useChecklistAssignees } = await import('../../../../../apps/console/src/features/checklists/use-checklist-assignees')
const { fetchAssigneesByChecklistId } = await import('../../../../../apps/console/src/data/fetch-assignees')
const key = workspaceResourceKey('a', 'checklist-assignees:run')
function view() {
  let result: ReturnType<typeof useChecklistAssignees> | null = null
  function Probe() { result = useChecklistAssignees('run', 'open-session', finishUpdates); return null }
  renderToStaticMarkup(createElement(QueryClientProvider, { client: queryClient }, createElement(Probe)))
  if (!result) throw new Error('Checklist assignee hook did not render')
  return result as ReturnType<typeof useChecklistAssignees>
}
beforeEach(() => { workspaceId = 'a'; generation = 0; permissions = { can_read: true, can_create: true, can_update: true, can_delete: true }; gate = deferred<void>(); server.clear(); vi.clearAllMocks() })
afterEach(clearWorkspaceResources)

test('a pending member is locked and a late failure preserves another confirmed assignment', async () => {
  queryClient.setQueryData(key, cached())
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
  expect(view().state.members).toEqual([second])
  expect(view().state.assigneesMap.get('item')).toEqual([second])
  gate.resolve()
  await pending
  expect(toast).toHaveBeenCalledWith(expect.objectContaining({ title: "Couldn't add assignee" }))
  expect(view().state.assigneesMap.get('item')).toEqual([second])
})

test.each(['add', 'remove'] as const)('a captured %s invalidates inactive A and return displays actual assignees, without touching B', async operation => {
  const initial = operation === 'add' ? {} : { item: [member] }
  server.set('a', initial)
  queryClient.setQueryData(key, cached(initial))
  const bKey = workspaceResourceKey('b', 'checklist-assignees:run')
  queryClient.setQueryData(bKey, cached())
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
  queryClient.setQueryData(key, cached())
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
  queryClient.setQueryData(key, cached())
  const pending = view().actions.add('item', member)
  await settle()
  clearWorkspaceResources()
  const replacement = cached({ 'new-session-item': [member] })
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
  expect(await fetchAssigneesByChecklistId('run', 'a')).toEqual(cached({ item: [member] }, [member]))
  expect(read).toHaveBeenCalledWith('run', 'a')
})

test('clearing all assignments keeps the team, invalidates personal work and uses one scoped write', async () => {
  const personal = workspaceResourceKey('a', 'checklist-assignments:member')
  queryClient.setQueryData(personal, ['one', 'two'])
  queryClient.setQueryData(key, cached({ one: [member], two: [member] }, [member]))
  view().actions.removeMember(member.id)
  expect(removeMember).not.toHaveBeenCalled()
  await view().actions.clearAssignments()
  expect(clearAssignments).toHaveBeenCalledExactlyOnceWith('run', 'a', 'open-session')
  expect(queryClient.getQueryState(personal)?.isInvalidated).toBe(true)
  expect(view().state.members).toEqual([member])
  expect(view().state.assigneesMap.size).toBe(0)
  view().actions.removeMember(member.id)
  await settle()
  expect(removeMember).toHaveBeenCalledWith('run', member.id, 'a', 'open-session')
  expect(view().state.members).toEqual([])
})

test('resetting a run requires update and delete access, waits for pending checklist writes, publishes the canonical run, and invalidates each affected personal cache', async () => {
  const personal = workspaceResourceKey('a', 'checklist-assignments:member')
  queryClient.setQueryData(personal, ['item'])
  queryClient.setQueryData(key, cached({ item: [member] }, [member]))
  queryClient.setQueryData(workspaceResourceKey('a', 'checklists'), [run])
  finishUpdates.mockRejectedValueOnce(new Error('Checklist save failed'))
  await expect(view().actions.resetRun()).rejects.toThrow('Checklist save failed')
  expect(resetRun).not.toHaveBeenCalled()
  const latestRun = { ...run, updatedAt: '2026-01-02T00:01:00Z' }
  queryClient.setQueryData(workspaceResourceKey('a', 'checklists'), [latestRun])
  finishUpdates.mockResolvedValue(undefined)
  await view().actions.resetRun()
  expect(resetRun).toHaveBeenCalledExactlyOnceWith('run', latestRun.updatedAt, 'a', 'open-session')
  expect(queryClient.getQueryData(workspaceResourceKey('a', 'checklists'))).toEqual([{ ...run, updatedAt: '2026-01-03T00:00:00Z', items: [{ ...run.items[0], checked: false }] }])
  expect(queryClient.getQueryState(personal)?.isInvalidated).toBe(true)
  expect(view().state.members).toEqual([member])
  expect(view().state.assigneesMap.size).toBe(0)
})

test('a reset is unavailable without both update and delete permission', async () => {
  permissions = { can_read: true, can_create: true, can_update: false, can_delete: true }
  queryClient.setQueryData(key, cached({ item: [member] }, [member]))
  const result = view()
  expect(result.state.canReset).toBe(false)
  await expect(result.actions.resetRun()).rejects.toThrow("Refresh this checklist before resetting it.")
  expect(resetRun).not.toHaveBeenCalled()
})

test('adding a checklist member does not assign an item and links the open activity session', async () => {
  queryClient.setQueryData(key, cached())
  view().actions.addMember(member)
  await settle()
  expect(addMember).toHaveBeenCalledWith('run', member.id, 'a', 'open-session')
  expect(view().state.members).toEqual([member])
  expect(view().state.assigneesMap.size).toBe(0)
})

test('a failed item save prevents an orphan assignment and offers a retry', async () => {
  queryClient.setQueryData(key, cached())
  finishUpdates.mockRejectedValueOnce(new Error('Checklist save failed'))
  await view().actions.add('new-item', member)
  expect(add).not.toHaveBeenCalled()
  expect(toast).toHaveBeenCalledWith(expect.objectContaining({ title: "Couldn't add assignee", description: 'Checklist save failed', retry: expect.any(Function) }))
  expect(view().state.members).toEqual([])
})
