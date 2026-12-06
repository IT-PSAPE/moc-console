type ConsoleQueryPolicy = {
  staleTime: number
  gcTime: number
  refetchInterval: number | false
  refetchIntervalInBackground: false
  refetchOnMount: true
  refetchOnWindowFocus: true
  refetchOnReconnect: true
}

/** Marks a query whose failures the screen already shows inline with a retry, so the global refresh notice stays quiet for it. */
export const inlineErrorQueryMeta = { inlineError: true }

const MINUTE = 60_000
const referenceResources = new Set([
  'request-categories', 'member-types', 'venues', 'venue-events',
  'notification-settings', 'notification-templates', 'youtube-playlists', 'preferences',
  'daily-quotes',
])
// These consumers live on pages or in open drawers, never in global providers.
const liveResources = new Set(['telegram-groups', 'users', 'notification-routes', 'scheduled-messages', 'daily-quote'])

export function consoleQueryPolicy(resource: string): ConsoleQueryPolicy {
  const family = resource.split(':')[0]
  const live = liveResources.has(family)
  return {
    staleTime: family === 'youtube-categories' ? 60 * MINUTE : referenceResources.has(family) ? 5 * MINUTE : live ? 30_000 : MINUTE,
    gcTime: 30 * MINUTE,
    refetchInterval: family === 'item-activity' || family === 'item-comments' ? 15_000 : live ? 30_000 : false,
    refetchIntervalInBackground: false,
    refetchOnMount: true,
    refetchOnWindowFocus: true,
    refetchOnReconnect: true,
  }
}
