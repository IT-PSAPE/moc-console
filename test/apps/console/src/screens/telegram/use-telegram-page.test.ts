import * as React from 'react'
import { beforeEach, expect, test, vi } from 'vitest'
import type { NotificationRoute } from '../../../../../../apps/console/src/data/notification-routes'
import type { TelegramGroup } from '../../../../../../apps/console/src/data/fetch-telegram-groups'
import { HookRuntime, createMockReactModule } from '../../../../broadcast/src/features/test-hook-runtime'
import { deferred, settle } from '../../../../../helpers/async'

const toast = vi.fn()
const setActive = vi.fn<(workspaceId: string, chatId: string, active: boolean) => Promise<void>>()
const fetchRoutes = vi.fn<(workspaceId: string) => Promise<NotificationRoute[]>>()
const scope = { workspaceId: 'workspace', session: 1, revision: 1 }
let groups: TelegramGroup[]
const updateData = vi.fn((update: (current: TelegramGroup[]) => TelegramGroup[]) => { groups = update(groups) })
function group(chatId: string, active = true): TelegramGroup { return { chatId, title: `Group ${chatId}`, active, removedAt: null, topics: [] } as TelegramGroup }
function route(chatId: string, enabled = true): NotificationRoute { return { id: `${chatId}-${enabled}`, workspaceId: 'workspace', eventType: 'request.created', groupChatId: chatId, threadId: null, userId: null, enabled, createdAt: '', updatedAt: '' } }

vi.doMock('react', () => ({ ...React, ...createMockReactModule() }))
vi.doMock('@moc/ui/components/feedback/feedback-provider', () => ({ useFeedback: () => ({ toast }) }))
vi.doMock('../../../../../../apps/console/src/data/fetch-telegram-groups', () => ({ fetchTelegramGroups: vi.fn(), setTelegramGroupActive: setActive }))
vi.doMock('../../../../../../apps/console/src/data/notification-routes', () => ({ fetchNotificationRoutes: fetchRoutes }))
vi.doMock('../../../../../../apps/console/src/hooks/use-workspace-resource', () => ({ useWorkspaceResource: () => ({ data: groups, load: vi.fn(), updateData, cacheScope: scope, isInitialLoading: false, error: null }) }))
vi.doMock('../../../../../../apps/console/src/features/users/users-provider', () => ({ useUsers: () => ({ state: { users: [], isInitialLoading: false, error: null }, actions: { retryUsers: vi.fn() } }) }))
vi.doMock('../../../../../../apps/console/src/lib/workspace-context', () => ({ useWorkspace: () => ({ currentWorkspaceId: 'workspace', role: { can_manage_roles: true } }) }))
vi.doMock('../../../../../../apps/console/src/data/workspace-resource-cache', () => ({ getWorkspaceResourceState: () => ({ data: groups }) }))
vi.doMock('../../../../../../apps/console/src/data/workspace-cache-scope', () => ({ isCurrentWorkspaceCacheScope: () => true }))
vi.doMock('../../../../../../apps/console/src/data/workspace-entity-cache', () => ({ invalidateWorkspaceScope: vi.fn() }))
vi.doMock('../../../../../../apps/console/src/data/workspace-mutation-queue', () => ({ queueWorkspaceMutation: (_scope: unknown, _key: string, operation: () => Promise<unknown>) => operation() }))
vi.doMock('../../../../../../apps/console/src/screens/telegram/use-notification-destination-reviews', () => ({ useNotificationDestinationReviews: () => ({ state: {}, actions: {}, meta: {} }) }))
const { useTelegramPage } = await import('../../../../../../apps/console/src/screens/telegram/use-telegram-page')

beforeEach(() => {
  vi.resetAllMocks()
  groups = [group('a'), group('b'), group('c', false)]
  setActive.mockResolvedValue(undefined)
  fetchRoutes.mockResolvedValue([])
  updateData.mockImplementation((update) => { groups = update(groups) })
})

test('disabling a group with active routes asks first and names how many events stop', async () => {
  fetchRoutes.mockResolvedValue([route('a'), route('a'), route('a', false), route('b')])
  const runtime = new HookRuntime(useTelegramPage)
  await runtime.render().actions.toggleGroup('a', false)
  expect(setActive).not.toHaveBeenCalled()
  expect(runtime.rerender().state.disableTarget).toEqual({ chatId: 'a', title: 'Group a', description: '2 routed events will stop reaching this group and its topics.' })
  expect(runtime.rerender().state.pendingChatIds).toEqual([])
  runtime.rerender().actions.changeDisableOpen(false)
  expect(runtime.rerender().state.disableTarget).toBeNull()
  expect(setActive).not.toHaveBeenCalled()
  await runtime.rerender().actions.toggleGroup('a', false)
  runtime.rerender().actions.confirmDisable()
  await settle()
  expect(setActive).toHaveBeenCalledExactlyOnceWith('workspace', 'a', false)
  runtime.unmount()
})

test('a group without active routes is disabled at once, and enabling never asks', async () => {
  fetchRoutes.mockResolvedValue([route('b'), route('a', false)])
  const runtime = new HookRuntime(useTelegramPage)
  await runtime.render().actions.toggleGroup('a', false)
  expect(setActive).toHaveBeenCalledWith('workspace', 'a', false)
  expect(runtime.rerender().state.disableTarget).toBeNull()
  fetchRoutes.mockClear()
  await runtime.rerender().actions.toggleGroup('c', true)
  expect(setActive).toHaveBeenCalledWith('workspace', 'c', true)
  expect(fetchRoutes).not.toHaveBeenCalled()
  runtime.unmount()
})

test('if routes cannot be checked the disable still asks, without a count', async () => {
  fetchRoutes.mockRejectedValue(new Error('Offline'))
  const runtime = new HookRuntime(useTelegramPage)
  await runtime.render().actions.toggleGroup('a', false)
  expect(runtime.rerender().state.disableTarget).toMatchObject({ chatId: 'a', description: 'Routed events will stop reaching this group and its topics.' })
  expect(setActive).not.toHaveBeenCalled()
  runtime.unmount()
})

test('only the toggled group is pending while another can be toggled at the same time', async () => {
  const first = deferred<void>()
  setActive.mockReturnValueOnce(first.promise)
  const runtime = new HookRuntime(useTelegramPage)
  const slow = runtime.render().actions.toggleGroup('c', true)
  await settle()
  expect(runtime.rerender().state.pendingChatIds).toEqual(['c'])
  await runtime.rerender().actions.toggleGroup('b', false)
  expect(setActive).toHaveBeenCalledWith('workspace', 'b', false)
  expect(runtime.rerender().state.pendingChatIds).toEqual(['c'])
  await runtime.rerender().actions.toggleGroup('c', true)
  expect(setActive).toHaveBeenCalledTimes(2)
  first.resolve()
  await slow
  expect(runtime.rerender().state.pendingChatIds).toEqual([])
  runtime.unmount()
})
