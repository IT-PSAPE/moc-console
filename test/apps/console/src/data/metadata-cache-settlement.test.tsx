import { QueryClientProvider } from '@tanstack/react-query'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import type { Role, User } from '@moc/types/requests'
import type { UserWithRole, UserPreferences } from '@moc/sdk/users'
import { deferred, settle } from '../../../../helpers/async'
import { queryClient } from '../../../../../apps/console/src/lib/query-client'
import { clearCurrentWorkspaceCache, setCurrentWorkspaceIdMirror } from '../../../../../apps/console/src/data/current-workspace'
import { setWorkspaceResourceData, workspaceResourceKey } from '../../../../../apps/console/src/data/workspace-resource-cache'

let workspaceId = 'workspace-a'
const admin: Role = { id: 'admin', name: 'Admin', can_read: true, can_update: true, can_create: true, can_delete: true, can_manage_roles: true }
const editor = { ...admin, id: 'editor', name: 'Editor' }
const viewer = { ...admin, id: 'viewer', name: 'Viewer' }
const roles = [admin, editor, viewer]
const user: User = { id: 'member', name: 'Alex', surname: 'Member', email: 'alex@example.test', avatarUrl: null, telegramChatId: null, currentDuty: null, statusMessage: null }
let memberRole = admin
let memberTypeId = 'initial'
let serverPreferences: UserPreferences = { defaultCalendarView: 'week', overviewItemKinds: ['request'] }
let serverVenue = { id: 'venue', name: 'Original hall', description: null, active: true }
const roleWrite = vi.fn<(...args: unknown[]) => Promise<void>>()
const typeWrite = vi.fn<(...args: unknown[]) => Promise<void>>()
const preferenceWrite = vi.fn<(...args: unknown[]) => Promise<void>>()
const venueActiveWrite = vi.fn<(...args: unknown[]) => Promise<void>>()
const linkWrite = vi.fn<(...args: unknown[]) => Promise<void>>()
vi.mock('../../../../../apps/console/src/lib/workspace-context', () => ({ useWorkspace: () => ({ currentWorkspaceId: workspaceId, role: admin, refresh: async () => undefined }) }))
vi.mock('../../../../../apps/console/src/lib/auth-context', () => ({ useAuth: () => ({ user: { id: 'member' } }) }))
vi.mock('@moc/ui/components/feedback/feedback-provider', () => ({ useFeedback: () => ({ toast: vi.fn() }) }))
vi.mock('../../../../../apps/console/src/data/fetch-users', () => ({
  assignUserRole: (...args: unknown[]) => roleWrite(...args), fetchUsersWithRoles: async () => [{ ...user, workspaceIds: [workspaceId], role: memberRole, memberTypeId }], fetchAvailableRoles: async () => roles,
  fetchWorkspaceInvitations: async () => [], inviteWorkspaceEmail: vi.fn(), resendWorkspaceInvitation: vi.fn(), revokeWorkspaceInvitation: vi.fn(), updateUserProfile: vi.fn(),
}))
vi.mock('../../../../../apps/console/src/features/users/member-type-service', () => ({ assignMemberType: (...args: unknown[]) => typeWrite(...args), fetchMemberTypes: async () => [], saveMemberTypeAndFetch: vi.fn() }))
vi.mock('../../../../../apps/console/src/data/user-preferences', () => ({ saveUserPreferences: (...args: unknown[]) => preferenceWrite(...args), fetchUserPreferences: async () => serverPreferences }))
vi.mock('../../../../../apps/console/src/data/fetch-venues', () => ({ fetchVenues: async () => [serverVenue] }))
vi.mock('../../../../../apps/console/src/data/mutate-venues', () => ({ createVenue: vi.fn(), updateVenue: vi.fn(), setVenueActive: (...args: unknown[]) => venueActiveWrite(...args) }))
vi.mock('../../../../../apps/console/src/lib/moc-client', () => ({ moc: { bookings: { setRequest: (...args: unknown[]) => linkWrite(...args) } } }))
const { useUsersState } = await import('../../../../../apps/console/src/features/users/use-users-state')
const { useUserPreferencesState } = await import('../../../../../apps/console/src/features/preferences/use-user-preferences-state')
const { useManagedVenueOptions } = await import('../../../../../apps/console/src/features/venues/use-managed-venue-option-resource')
const { setRecordRequest } = await import('../../../../../apps/console/src/data/request-links')

function read<T>(hook: () => T): T {
  let result: T | undefined
  function Probe() { result = hook(); return null }
  renderToStaticMarkup(createElement(QueryClientProvider, { client: queryClient }, createElement(Probe)))
  if (result === undefined) throw new Error('Hook did not render')
  return result
}
function seedUsers(): void {
  const member: UserWithRole = { ...user, workspaceIds: [workspaceId], role: memberRole, memberTypeId }
  setWorkspaceResourceData(workspaceId, 'users:managed', { users: [member], roles, invitations: [] })
}
beforeEach(() => { clearCurrentWorkspaceCache(); workspaceId = 'workspace-a'; setCurrentWorkspaceIdMirror(workspaceId); memberRole = admin; memberTypeId = 'initial'; serverVenue = { ...serverVenue, name: 'Original hall', active: true }; vi.clearAllMocks() })
afterEach(clearCurrentWorkspaceCache)

test('role changes serialize across consumers and finish with canonical membership', async () => {
  seedUsers()
  const held = deferred<void>()
  roleWrite.mockImplementationOnce(async () => { memberRole = viewer; await held.promise }).mockImplementationOnce(async () => { memberRole = editor })
  const first = read(useUsersState).actions.changeRole(user.id, viewer.id)
  await settle()
  const second = read(useUsersState).actions.changeRole(user.id, editor.id)
  await settle()
  expect(roleWrite).toHaveBeenCalledTimes(1)
  held.resolve()
  await Promise.all([first, second])
  expect(read(useUsersState).state.users[0].role?.id).toBe(editor.id)
  expect(memberRole.id).toBe(editor.id)
})

test('member type assignment serializes and reads the canonical user field', async () => {
  seedUsers()
  const held = deferred<void>()
  typeWrite.mockImplementationOnce(async () => { memberTypeId = 'first'; await held.promise }).mockImplementationOnce(async () => { memberTypeId = 'second' })
  const first = read(useUsersState).actions.memberTypes.assign(user.id, 'first')
  await settle()
  const second = read(useUsersState).actions.memberTypes.assign(user.id, 'second')
  held.resolve()
  await Promise.all([first, second])
  expect(read(useUsersState).state.users[0].memberTypeId).toBe('second')
})

test('a preference acknowledgement reads canonical values instead of replaying a stale patch', async () => {
  const key = ['user', user.id, 'preferences']
  serverPreferences = { defaultCalendarView: 'week', overviewItemKinds: ['request'] }
  queryClient.setQueryData(key, serverPreferences)
  const held = deferred<void>()
  preferenceWrite.mockImplementationOnce(async () => { serverPreferences = { ...serverPreferences, defaultCalendarView: 'day' }; await held.promise })
  const changing = read(useUserPreferencesState).actions.changeDefaultCalendarView('day')
  await settle()
  serverPreferences = { ...serverPreferences, defaultCalendarView: 'month' }
  queryClient.setQueryData(key, serverPreferences)
  held.resolve(); await changing
  expect(read(useUserPreferencesState).state.defaultCalendarView).toBe('month')
})

test('Venue availability does not replay its captured sibling name after a newer canonical rename', async () => {
  setWorkspaceResourceData(workspaceId, 'venues', [serverVenue])
  const held = deferred<void>()
  venueActiveWrite.mockImplementationOnce(async () => { serverVenue = { ...serverVenue, active: false }; await held.promise })
  const changing = read(useManagedVenueOptions).changeActive(serverVenue, false)
  await settle()
  serverVenue = { ...serverVenue, name: 'Newer hall' }
  setWorkspaceResourceData(workspaceId, 'venues', [serverVenue])
  held.resolve(); await changing
  expect(read(useManagedVenueOptions).options[0]).toEqual(serverVenue)
})

test('a direct relationship acknowledgement cannot patch a replacement session cache', async () => {
  const key = workspaceResourceKey(workspaceId, 'bookings')
  queryClient.setQueryData(key, [{ id: 'booking', title: 'Old', requestId: null }])
  const held = deferred<void>()
  linkWrite.mockReturnValueOnce(held.promise)
  const changing = setRecordRequest('booking', 'booking', 'old-private-request', null, workspaceId)
  await settle()
  clearCurrentWorkspaceCache(); setCurrentWorkspaceIdMirror(workspaceId)
  const replacement = [{ id: 'booking', title: 'New', requestId: 'new-request' }]
  queryClient.setQueryData(key, replacement)
  held.resolve(); await changing
  expect(queryClient.getQueryData(key)).toEqual(replacement)
})
