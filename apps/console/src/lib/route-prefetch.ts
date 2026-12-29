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

type ConnectionHints = { saveData?: boolean; effectiveType?: string }

function isConnectionLimited(): boolean {
    const connection = (navigator as Navigator & { connection?: ConnectionHints }).connection
    return Boolean(connection?.saveData) || /(^|-)2g$|^3g$/.test(connection?.effectiveType ?? '')
}

// Long enough for the first screen to have its records: before that, these files would compete with them.
const FIRST_SCREEN_MS = 4000

/** Warms the main destinations after the first screen has settled. Returns a function that cancels the pending work. */
export function prefetchRoutesWhenIdle(): () => void {
    if (isConnectionLimited()) return () => undefined
    let idleHandle: number | undefined

    function warm() {
        [...idleRoutes, ...idleDetailRoutes].forEach((route) => prefetchRoute(`/${route}`))
    }

    const timer = window.setTimeout(() => {
        if (typeof window.requestIdleCallback === 'function') idleHandle = window.requestIdleCallback(warm)
        else warm()
    }, FIRST_SCREEN_MS)

    return () => {
        window.clearTimeout(timer)
        if (idleHandle !== undefined) window.cancelIdleCallback(idleHandle)
    }
}
