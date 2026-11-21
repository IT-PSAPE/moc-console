import { matchPath } from 'react-router-dom'
import { routes } from '@/screens/console-routes'

export const appTitle = 'MOC Console'

type RouteTitle = { title: string; usesRecordTitle: boolean }

// Detail routes use the record's own title once the page has rendered it; the label here covers the load.
const routeTitles: ReadonlyArray<readonly [pattern: string, title: string, usesRecordTitle: boolean]> = [
    [routes.login, 'Sign in', false],
    [routes.privacy, 'Privacy policy', false],
    [routes.terms, 'Terms of use', false],
    [routes.support, 'Support', false],
    [routes.zoomDocs, 'Zoom documentation', false],
    [routes.zoomReviewTestPlan, 'Zoom review test plan', false],
    [routes.overview, 'Overview', false],
    [routes.work, 'Work', false],
    [routes.schedule, 'Work', false],
    [routes.telegram, 'Telegram', false],
    [routes.venueCatalog, 'Venue catalog', false],
    [routes.dailyQuotes, 'Daily quotes', false],
    [routes.members, 'Members', false],
    [routes.broadcasts, 'Broadcasts', false],
    [routes.requests, 'Requests', false],
    [routes.requestsDetail, 'Request', true],
    [routes.equipment, 'Equipment', false],
    [routes.equipmentDetail, 'Equipment', true],
    [routes.bookings, 'Equipment bookings', false],
    [routes.bookingDetail, 'Equipment booking', true],
    [routes.venues, 'Venue bookings', false],
    [routes.venueBookingDetail, 'Venue booking', true],
    [routes.checklists, 'Checklists', false],
    [routes.checklistTemplates, 'Checklist templates', false],
    [routes.checklistDetail, 'Checklist', true],
    [routes.streams, 'Streams', false],
    [routes.streamDetail, 'Stream', true],
    [routes.meetingDetail, 'Meeting', true],
    [routes.settings, 'Settings', false],
    [routes.messageTemplateDetail, 'Message template', false],
    [routes.scheduledMessages, 'Messages', false],
    [routes.scheduledMessageNew, 'New message', false],
]

export function getRouteTitle(pathname: string): RouteTitle {
    for (const [pattern, title, usesRecordTitle] of routeTitles) {
        if (matchPath(pattern, pathname)) return { title, usesRecordTitle }
    }
    return { title: appTitle, usesRecordTitle: false }
}

export function formatDocumentTitle(title: string): string {
    return title === appTitle ? appTitle : `${title} · ${appTitle}`
}
