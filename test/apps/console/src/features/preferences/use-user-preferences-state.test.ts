import * as React from 'react'
import { beforeEach, expect, test, vi } from 'vitest'
import type { UserPreferences } from '@moc/sdk/users'
import { HookRuntime, createMockReactModule } from '../../../../broadcast/src/features/test-hook-runtime'
import { deferred } from '../../../../../helpers/async'
import { advanceWorkspaceCacheSession } from '../../../../../../apps/console/src/data/workspace-cache-scope'

let preferences: UserPreferences | undefined
let serverPreferences: UserPreferences
let generation = 1
let cachePresent = true
const save = vi.fn()
const invalidateQueries = vi.fn()
const setQueryData = vi.fn((_key: readonly unknown[], updater: (current: UserPreferences | undefined) => UserPreferences | undefined) => { preferences = updater(preferences) })
const fetchLatest = vi.fn(async () => serverPreferences)
const fetchQuery = vi.fn(async (options: { queryFn: () => Promise<UserPreferences> }) => { preferences = await options.queryFn(); return preferences })
vi.doMock('react', () => ({ ...React, ...createMockReactModule() }))
vi.doMock('@tanstack/react-query', () => ({
  useQuery: () => ({ data: preferences, isPending: !preferences, error: null, refetch: vi.fn() }),
  useQueryClient: () => ({ fetchQuery, setQueryData, cancelQueries: vi.fn(), invalidateQueries, getQueryState: () => cachePresent ? {} : undefined }),
}))
vi.doMock('../../../../../../apps/console/src/lib/auth-context', () => ({ useAuth: () => ({ user: { id: 'user' } }) }))
vi.doMock('../../../../../../apps/console/src/data/current-workspace', () => ({ getCurrentWorkspaceGeneration: () => generation }))
vi.doMock('../../../../../../apps/console/src/data/user-preferences', () => ({ fetchUserPreferences: fetchLatest, saveUserPreferences: save }))
const { useUserPreferencesState } = await import('../../../../../../apps/console/src/features/preferences/use-user-preferences-state')

beforeEach(() => {
  preferences = { defaultCalendarView: 'week', overviewItemKinds: ['request', 'venue'] }
  serverPreferences = { ...preferences }
  advanceWorkspaceCacheSession()
  generation = 1
  cachePresent = true
  save.mockReset().mockImplementation(async (patch: Partial<UserPreferences>) => { serverPreferences = { ...serverPreferences, ...patch } })
  fetchQuery.mockClear()
  setQueryData.mockClear()
  invalidateQueries.mockReset()
})

test('overview changes autosave immediately and preserve the default calendar view', async () => {
  const runtime = new HookRuntime(useUserPreferencesState)
  await runtime.render().actions.changeOverviewItemKinds(['stream', 'equipment'])
  const result = runtime.rerender()
  expect(save).toHaveBeenCalledWith({ overviewItemKinds: ['equipment', 'stream'] })
  expect(preferences).toEqual({ defaultCalendarView: 'week', overviewItemKinds: ['equipment', 'stream'] })
  expect(result.state.overviewItemKinds).toEqual(['equipment', 'stream'])
  runtime.unmount()
})

test('choosing the stored overview items again does not save', async () => {
  const runtime = new HookRuntime(useUserPreferencesState)
  await runtime.render().actions.changeOverviewItemKinds(['venue', 'request'])
  expect(save).not.toHaveBeenCalled()
  runtime.unmount()
})

test('saving the calendar default preserves the stored overview choices', async () => {
  const runtime = new HookRuntime(useUserPreferencesState)
  await runtime.render().actions.changeDefaultCalendarView('day')
  expect(save).toHaveBeenCalledWith({ defaultCalendarView: 'day' })
  expect(preferences?.overviewItemKinds).toEqual(['request', 'venue'])
  runtime.unmount()
})

test('an empty overview preference is saved explicitly and survives a new consumer', async () => {
  const runtime = new HookRuntime(useUserPreferencesState)
  await runtime.render().actions.changeOverviewItemKinds([])
  runtime.unmount()
  const returning = new HookRuntime(useUserPreferencesState)
  expect(returning.render().state.overviewItemKinds).toEqual([])
  returning.unmount()
})

test('a failed save keeps the unsaved choice visible and retry saves it', async () => {
  save.mockRejectedValueOnce(new Error('Offline'))
  const runtime = new HookRuntime(useUserPreferencesState)
  await runtime.render().actions.changeOverviewItemKinds(['equipment'])
  expect(runtime.rerender().state).toMatchObject({ overviewItemKinds: ['equipment'], saveStatus: 'error' })
  expect(preferences?.overviewItemKinds).toEqual(['request', 'venue'])
  await runtime.rerender().actions.retrySave()
  expect(save).toHaveBeenLastCalledWith({ overviewItemKinds: ['equipment'] })
  expect(preferences?.overviewItemKinds).toEqual(['equipment'])
  expect(runtime.rerender().state.saveStatus).not.toBe('error')
  runtime.unmount()
})

test('a second change while saving is queued and both values persist', async () => {
  const pending = deferred<void>()
  save.mockReturnValueOnce(pending.promise)
  const runtime = new HookRuntime(useUserPreferencesState)
  const first = runtime.render().actions.changeDefaultCalendarView('day')
  const second = runtime.rerender().actions.changeOverviewItemKinds(['stream'])
  expect(runtime.rerender().state).toMatchObject({ defaultCalendarView: 'day', overviewItemKinds: ['stream'], isSaving: true })
  pending.resolve()
  await first
  await second
  expect(preferences).toEqual({ defaultCalendarView: 'day', overviewItemKinds: ['stream'] })
  expect(runtime.rerender().state.isSaving).toBe(false)
  runtime.unmount()
})

test('a completed save across a workspace switch refreshes the mounted user preferences', async () => {
  const pending = deferred<void>()
  save.mockReturnValueOnce(pending.promise)
  const runtime = new HookRuntime(useUserPreferencesState)
  const saving = runtime.render().actions.changeOverviewItemKinds(['equipment'])
  generation += 1
  pending.resolve()
  await saving
  expect(setQueryData).not.toHaveBeenCalled()
  expect(fetchQuery).toHaveBeenCalledWith(expect.objectContaining({ queryKey: ['user', 'user', 'preferences'], staleTime: 0 }))
  runtime.unmount()
})

test('a completed save cannot recreate preferences after sign-out clears the cache', async () => {
  const pending = deferred<void>()
  save.mockReturnValueOnce(pending.promise)
  const runtime = new HookRuntime(useUserPreferencesState)
  const saving = runtime.render().actions.changeOverviewItemKinds(['equipment'])
  generation += 1
  cachePresent = false
  advanceWorkspaceCacheSession()
  pending.resolve()
  await saving
  expect(setQueryData).not.toHaveBeenCalled()
  expect(invalidateQueries).not.toHaveBeenCalled()
  expect(fetchQuery).not.toHaveBeenCalled()
  runtime.unmount()
})
