import { matchPath } from 'react-router-dom'
import { routes } from '@/screens/console-routes'
import { routeModules } from './route-modules'

type RouteLoader = () => Promise<unknown>

// More specific patterns come first so `checklists/templates` is not read as `checklists/:id`.
const prefetchTargets: ReadonlyArray<readonly [string, RouteLoader]> = [
    [routes.overview, routeModules.overviewPage],
    [routes.work, routeModules.schedulePage],
    [routes.requests, routeModules.requestsScreen],
    [routes.requestsDetail, routeModules.requestDetailScreen],
    [routes.bookings, routeModules.bookingsScreen],
    [routes.bookingDetail, routeModules.bookingDetailScreen],
    [routes.equipment, routeModules.equipmentScreen],
    [routes.equipmentDetail, routeModules.equipmentDetailScreen],
    [routes.venues, routeModules.venueBookingsScreen],
    [routes.venueBookingDetail, routeModules.venueBookingDetailScreen],
    [routes.streams, routeModules.streamsScreen],
    [routes.streamDetail, routeModules.streamDetailScreen],
    [routes.meetingDetail, routeModules.meetingDetailScreen],
    [routes.checklistTemplates, routeModules.checklistTemplatesScreen],
    [routes.checklists, routeModules.checklistsScreen],
    [routes.checklistDetail, routeModules.checklistDetailScreen],
    [routes.broadcasts, routeModules.broadcastsScreen],
    [routes.members, routeModules.membersScreen],
    [routes.telegram, routeModules.telegramPage],
    [routes.dailyQuotes, routeModules.dailyQuotesScreen],
    [routes.venueCatalog, routeModules.venueCatalogPage],
    [routes.settings, routeModules.settingsScreen],
    [routes.scheduledMessages, routeModules.scheduledMessagesLayout],
    [routes.scheduledMessages, routeModules.scheduledMessagesScreen],
    [routes.scheduledMessageNew, routeModules.scheduledMessageComposeScreen],
]

const idleRoutes = [routes.overview, routes.work, routes.requests, routes.bookings, routes.equipment, routes.venues, routes.streams, routes.checklists, routes.scheduledMessages]

// Records opened from those lists. They come second so a list never waits behind them.
const idleDetailRoutes = [routes.requestsDetail, routes.bookingDetail, routes.equipmentDetail, routes.venueBookingDetail, routes.checklistDetail, routes.streamDetail, routes.meetingDetail]

const requested = new Set<RouteLoader>()

function loadOnce(load: RouteLoader): void {
    if (requested.has(load)) return
    requested.add(load)
    load().catch(() => requested.delete(load))
}

/** Starts downloading the screen chunks for a destination so navigating there does not wait on the network. */
export function prefetchRoute(href: string): void {
    const pathname = href.split(/[?#]/)[0]
    for (const [pattern, load] of prefetchTargets) {
        if (matchPath(pattern, pathname)) loadOnce(load)
    }
}

/** Warms the main destinations once the browser is idle. Returns a function that cancels the pending work. */
export function prefetchRoutesWhenIdle(): () => void {
    const schedule = typeof window.requestIdleCallback === 'function' ? window.requestIdleCallback : (callback: () => void) => window.setTimeout(callback, 2000)
    const cancel = typeof window.cancelIdleCallback === 'function' ? window.cancelIdleCallback : window.clearTimeout
    const handle = schedule(() => [...idleRoutes, ...idleDetailRoutes].forEach((route) => prefetchRoute(`/${route}`)))
    return () => cancel(handle)
}
