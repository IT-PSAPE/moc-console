import * as React from 'react'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { HookRuntime, createMockReactModule } from '../../../broadcast/src/features/test-hook-runtime'
import { deferred, settle } from '../../../../helpers/async'
import { queryClient } from '../../../../../apps/console/src/lib/query-client'
import { clearCurrentWorkspaceCache, setCurrentWorkspaceIdMirror } from '../../../../../apps/console/src/data/current-workspace'
import { captureWorkspaceCacheScope, isCurrentWorkspaceCacheScope } from '../../../../../apps/console/src/data/workspace-cache-scope'
import { invalidateWorkspaceScope } from '../../../../../apps/console/src/data/workspace-entity-cache'
import { setWorkspaceResourceData, updateWorkspaceResourceData, workspaceResourceKey } from '../../../../../apps/console/src/data/workspace-resource-cache'
import type { TelegramGroup } from '../../../../../apps/console/src/data/fetch-telegram-groups'

let workspaceId = 'a'
const groupWrite = vi.fn<(...args: unknown[]) => Promise<void>>()
const toast = vi.fn()
vi.doMock('react', () => ({ ...React, ...createMockReactModule() }))
vi.doMock('../../../../../apps/console/src/lib/workspace-context', () => ({ useWorkspace: () => ({ currentWorkspaceId: workspaceId, role: { can_manage_roles: true } }) }))
vi.doMock('@moc/ui/components/feedback/feedback-provider', () => ({ useFeedback: () => ({ toast }) }))
vi.doMock('../../../../../apps/console/src/features/users/users-provider', () => ({ useUsers: () => ({ state: { users: [], isInitialLoading: false }, actions: { retryUsers: vi.fn() } }) }))
vi.doMock('../../../../../apps/console/src/data/fetch-telegram-groups', () => ({ fetchTelegramGroups: vi.fn(), setTelegramGroupActive: (...args: unknown[]) => groupWrite(...args) }))
vi.doMock('../../../../../apps/console/src/data/notification-routes', () => ({ fetchNotificationRoutes: () => Promise.resolve([]) }))
vi.doMock('../../../../../apps/console/src/screens/telegram/use-notification-destination-reviews', () => ({ useNotificationDestinationReviews: () => ({ state: {}, actions: {}, meta: {} }) }))
vi.doMock('../../../../../apps/console/src/hooks/use-workspace-resource', () => ({ useWorkspaceResource: () => {
  const scope = captureWorkspaceCacheScope(workspaceId)
  return {
    data: queryClient.getQueryData<TelegramGroup[]>(workspaceResourceKey(workspaceId, 'telegram-groups')) ?? [], load: vi.fn(), cacheScope: scope,
    updateData: (updater: (rows: TelegramGroup[]) => TelegramGroup[]) => { if (isCurrentWorkspaceCacheScope(scope)) updateWorkspaceResourceData<TelegramGroup[]>(scope.workspaceId, 'telegram-groups', current => current && updater(current)) },
  }
} }))
const { useTelegramPage } = await import('../../../../../apps/console/src/screens/telegram/use-telegram-page')
const { useSettingsAutosave } = await import('../../../../../apps/console/src/screens/account/settings/use-settings-autosave')
const { useProviderSync } = await import('../../../../../apps/console/src/features/streams/use-provider-sync')
const group = { chatId: 'chat', title: 'Group', active: true, topics: [] } as unknown as TelegramGroup
beforeEach(() => { clearCurrentWorkspaceCache(); workspaceId = 'a'; setCurrentWorkspaceIdMirror(workspaceId); vi.clearAllMocks(); queryClient.setQueryData(workspaceResourceKey(workspaceId, 'telegram-groups'), [group]) })
afterEach(clearCurrentWorkspaceCache)

test('a failed Telegram mutation rolls back and invalidates its cache after its view unmounts', async () => {
  const held = deferred<void>()
  groupWrite.mockImplementationOnce(async () => { await held.promise; throw new Error('Offline') })
  const runtime = new HookRuntime(useTelegramPage)
  const changing = runtime.render().actions.toggleGroup(group.chatId, false)
  await settle()
  expect(queryClient.getQueryData<TelegramGroup[]>(workspaceResourceKey('a', 'telegram-groups'))?.[0].active).toBe(false)
  runtime.unmount()
  held.resolve()
  await changing
  const state = queryClient.getQueryState<TelegramGroup[]>(workspaceResourceKey('a', 'telegram-groups'))
  expect(state?.data?.[0].active).toBe(true)
  expect(state?.isInvalidated).toBe(true)
  expect(toast).not.toHaveBeenCalled()
})

test('a failed Telegram completion cannot roll back a replacement session cache', async () => {
  const held = deferred<void>()
  groupWrite.mockImplementationOnce(async () => { await held.promise; throw new Error('Old failure') })
  const runtime = new HookRuntime(useTelegramPage)
  const changing = runtime.render().actions.toggleGroup(group.chatId, false)
  await settle()
  runtime.unmount()
  clearCurrentWorkspaceCache()
  const replacement = [{ ...group, title: 'Replacement session', active: false }]
  queryClient.setQueryData(workspaceResourceKey('a', 'telegram-groups'), replacement)
  held.resolve()
  await changing
  expect(queryClient.getQueryData(workspaceResourceKey('a', 'telegram-groups'))).toEqual(replacement)
  expect(queryClient.getQueryState(workspaceResourceKey('a', 'telegram-groups'))?.isInvalidated).toBe(false)
})

test('an acknowledged settings autosave invalidates captured data after unmount without publishing to a new form', async () => {
  const key = workspaceResourceKey('a', 'notification-settings')
  queryClient.setQueryData(key, { timezone: 'UTC' })
  const scope = captureWorkspaceCacheScope('a')
  const held = deferred<Partial<{ timezone: string }>>()
  const onSaved = vi.fn()
  const runtime = new HookRuntime(() => useSettingsAutosave({ scope: 'a', saved: { timezone: 'UTC' }, persist: () => held.promise, onSaved, invalidate: () => invalidateWorkspaceScope(scope, 'notification-settings') }))
  runtime.render().actions.setField('timezone', 'Africa/Johannesburg')
  const saving = runtime.rerender().actions.saveField('timezone')
  await settle()
  runtime.unmount()
  held.resolve({ timezone: 'Africa/Johannesburg' })
  await saving
  expect(onSaved).not.toHaveBeenCalled()
  expect(queryClient.getQueryState(key)?.isInvalidated).toBe(true)
})

test('settings invalidation after sign-out cannot touch the replacement session query', async () => {
  const key = workspaceResourceKey('a', 'notification-settings')
  const scope = captureWorkspaceCacheScope('a')
  const held = deferred<Partial<{ timezone: string }>>()
  const runtime = new HookRuntime(() => useSettingsAutosave({ scope: 'a', saved: { timezone: 'UTC' }, persist: () => held.promise, onSaved: vi.fn(), invalidate: () => invalidateWorkspaceScope(scope, 'notification-settings') }))
  runtime.render().actions.setField('timezone', 'Africa/Johannesburg')
  const saving = runtime.rerender().actions.saveField('timezone')
  await settle(); runtime.unmount(); clearCurrentWorkspaceCache()
  queryClient.setQueryData(key, { timezone: 'Europe/London' })
  held.resolve({ timezone: 'Africa/Johannesburg' }); await saving
  expect(queryClient.getQueryState(key)?.isInvalidated).toBe(false)
})

test('provider sync settles its captured cache after unmount without late success feedback', async () => {
  const held = deferred<Array<{ id: string; updatedAt: string }>>()
  const clearFailure = vi.fn()
  const runtime = new HookRuntime(() => useProviderSync({ workspaceId: 'a', enabled: true, ready: false, request: () => held.promise,
    applyResult: rows => setWorkspaceResourceData('a', 'streams', rows), clearFailure, describeFailure: () => 'Failed', successTitle: 'Synced', errorMessage: 'Failed' }))
  const syncing = runtime.render().actions.sync()
  await settle(); runtime.unmount()
  const rows = [{ id: 'discovered', updatedAt: '2026-11-18T12:00:00Z' }]
  held.resolve(rows); await syncing
  expect(queryClient.getQueryData(workspaceResourceKey('a', 'streams'))).toEqual(rows)
  expect(clearFailure).not.toHaveBeenCalled()
  expect(toast).not.toHaveBeenCalled()
})

test('provider sync cannot repopulate a replacement authenticated session after unmount', async () => {
  const held = deferred<Array<{ id: string }>>()
  const applyResult = vi.fn()
  const runtime = new HookRuntime(() => useProviderSync({ workspaceId: 'a', enabled: true, ready: false, request: () => held.promise,
    applyResult, clearFailure: vi.fn(), describeFailure: () => 'Failed', successTitle: 'Synced', errorMessage: 'Failed' }))
  const syncing = runtime.render().actions.sync()
  await settle(); runtime.unmount(); clearCurrentWorkspaceCache()
  held.resolve([{ id: 'old-session' }]); await syncing
  expect(applyResult).not.toHaveBeenCalled()
})
