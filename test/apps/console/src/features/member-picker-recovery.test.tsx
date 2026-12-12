import { QueryClientProvider } from '@tanstack/react-query'
import { renderToStaticMarkup } from 'react-dom/server'
import type { ComponentProps } from 'react'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import type { User } from '@moc/types/requests'
import { renderQueryHook } from '../../../../helpers/query-hook'
import { queryClient } from '../../../../../apps/console/src/lib/query-client'
import { clearCurrentWorkspaceCache, setCurrentWorkspaceIdMirror } from '../../../../../apps/console/src/data/current-workspace'
import { loadWorkspaceResource, setWorkspaceResourceData } from '../../../../../apps/console/src/data/workspace-resource-cache'

const fetchMembers = vi.fn<() => Promise<User[]>>()
vi.mock('../../../../../apps/console/src/data/fetch-assignees', () => ({ fetchAllUsers: () => fetchMembers() }))
vi.mock('../../../../../apps/console/src/lib/workspace-context', () => ({ useWorkspace: () => ({ currentWorkspaceId: 'workspace' }) }))
const { MemberPickerPanel } = await import('../../../../../apps/console/src/features/assignees/member-picker-panel')
const { useMemberPicker } = await import('../../../../../apps/console/src/features/assignees/use-member-picker')
const member: User = { id: 'member', name: 'Alex', surname: 'Member', email: 'alex@example.test', avatarUrl: null, telegramChatId: null, currentDuty: null, statusMessage: null }
const onAdd = vi.fn()
const onRemove = vi.fn()

function panel(assignees: User[] = [], actions: Pick<ComponentProps<typeof MemberPickerPanel>, 'onAdd' | 'onRemove'> = { onAdd, onRemove }): string {
  return renderToStaticMarkup(<QueryClientProvider client={queryClient}><MemberPickerPanel assignees={assignees} {...actions} /></QueryClientProvider>)
}

function picker() { return renderQueryHook(() => useMemberPicker({ assignees: [], onAdd }), queryClient) }

beforeEach(() => { clearCurrentWorkspaceCache(); setCurrentWorkspaceIdMirror('workspace'); vi.resetAllMocks() })
afterEach(clearCurrentWorkspaceCache)

test('an initial member failure renders recovery instead of a false empty list and retries successfully', async () => {
  await loadWorkspaceResource('workspace', 'members', async () => { throw new Error('Offline') }).catch(() => undefined)
  const failed = panel()
  expect(failed).toContain('Couldn&#x27;t load members')
  expect(failed).toContain('Retry')
  expect(failed).not.toContain('No members found')
  fetchMembers.mockResolvedValueOnce([member])
  await picker().actions.retry()
  expect(panel()).toContain('Alex')
  expect(panel()).not.toContain('Couldn&#x27;t load members')
})

test('a failed refresh keeps available and assigned members visible alongside retry', async () => {
  setWorkspaceResourceData('workspace', 'members', [member])
  await loadWorkspaceResource('workspace', 'members', async () => { throw new Error('Offline') }, true).catch(() => undefined)
  expect(picker().state.groups).toEqual([{ label: 'Members', members: [member] }])
  expect(picker().state.error?.message).toBe('Offline')
  expect(panel()).toContain('Alex')
  expect(panel()).toContain('Retry')
  expect(panel([member])).toContain('Remove Alex Member')
  expect(panel([member])).not.toContain('No members found')
})

test('add-only callers can search and assign without exposing removal controls', () => {
  setWorkspaceResourceData('workspace', 'members', [{ ...member, id: 'available', name: 'Taylor', surname: 'Available' }])
  const markup = panel([member], { onAdd })
  expect(markup).toContain('Search members')
  expect(markup).toContain('Taylor')
  expect(markup).toContain('Alex')
  expect(markup).not.toContain('Remove Alex Member')
})

test('remove-only callers keep assigned members without search or available-member actions', () => {
  setWorkspaceResourceData('workspace', 'members', [{ ...member, id: 'available', name: 'Taylor', surname: 'Available' }])
  const markup = panel([member], { onRemove })
  expect(markup).toContain('Remove Alex Member')
  expect(markup).not.toContain('Search members')
  expect(markup).not.toContain('Taylor')
})

test('read-only callers retain the assigned list without mutation or irrelevant load-error controls', async () => {
  await loadWorkspaceResource('workspace', 'members', async () => { throw new Error('Offline') }).catch(() => undefined)
  const markup = panel([member], {})
  expect(markup).toContain('Alex')
  expect(markup).not.toContain('Search members')
  expect(markup).not.toContain('Remove Alex Member')
  expect(markup).not.toContain('Retry')
})

test('preferred members lead the picker, without duplicates or members already assigned', () => {
  const other = { ...member, id: 'other', name: 'Abby' }
  const assigned = { ...member, id: 'assigned', name: 'Ben' }
  setWorkspaceResourceData('workspace', 'members', [other, assigned, member])
  const result = renderQueryHook(() => useMemberPicker({
    assignees: [assigned], onAdd, preferred: { label: 'Checklist members', members: [assigned, member] },
  }), queryClient)
  expect(result.state.groups).toEqual([{ label: 'Checklist members', members: [member] }, { label: 'Other members', members: [other] }])
})
