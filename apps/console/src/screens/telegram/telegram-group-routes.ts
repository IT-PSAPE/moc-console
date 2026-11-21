import type { NotificationRoute } from '@/data/notification-routes'

/** Enabled routes that deliver into a group or any of its topics. */
export function countActiveGroupRoutes(routes: readonly NotificationRoute[], groupChatId: string): number {
  return routes.filter(route => route.groupChatId === groupChatId && route.enabled).length
}

export function disableGroupDescription(routeCount: number | null): string {
  if (routeCount === null) return 'Routed events will stop reaching this group and its topics.'
  return `${routeCount} routed ${routeCount === 1 ? 'event' : 'events'} will stop reaching this group and its topics.`
}
