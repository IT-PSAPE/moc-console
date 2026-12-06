import { expect, test } from 'vitest'
import type { NotificationRoute } from '../../../../../../apps/console/src/data/notification-routes'
import { countActiveGroupRoutes, disableGroupDescription } from '../../../../../../apps/console/src/screens/telegram/telegram-group-routes'

const base = { workspaceId: 'w', eventType: 'request.created', userId: null, createdAt: '', updatedAt: '' } as const
const routes: NotificationRoute[] = [
  { ...base, id: '1', groupChatId: 'a', threadId: null, enabled: true },
  { ...base, id: '2', groupChatId: 'a', threadId: 7, enabled: true },
  { ...base, id: '3', groupChatId: 'a', threadId: null, enabled: false },
  { ...base, id: '4', groupChatId: 'b', threadId: null, enabled: true },
  { ...base, id: '5', groupChatId: null, threadId: null, userId: 'u', enabled: true },
]

test('counts enabled routes into a group and its topics only', () => {
  expect(countActiveGroupRoutes(routes, 'a')).toBe(2)
  expect(countActiveGroupRoutes(routes, 'b')).toBe(1)
  expect(countActiveGroupRoutes(routes, 'missing')).toBe(0)
})

test('the confirmation names the number of events, or stays generic when unknown', () => {
  expect(disableGroupDescription(1)).toBe('1 routed event will stop reaching this group and its topics.')
  expect(disableGroupDescription(3)).toBe('3 routed events will stop reaching this group and its topics.')
  expect(disableGroupDescription(null)).toBe('Routed events will stop reaching this group and its topics.')
})
