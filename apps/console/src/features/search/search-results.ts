import { venueBookingEventLabel, type VenueBooking } from '@moc/types/venues'
import type { Booking } from '@moc/types/equipment/booking'
import type { Equipment } from '@moc/types/equipment/equipment'
import type { Checklist } from '@moc/types/checklists'
import type { Request } from '@moc/types/requests'
import type { Stream } from '@moc/types/streams/stream'
import type { ZoomMeeting } from '@moc/types/streams/zoom'
import { ListChecks as TaskList, Package, VideoCamera } from '@moc/ui/icons'
import { routes } from '@/screens/console-routes'
import { scheduleItemIcons } from '@/features/schedule/schedule-item-icons'
import type { SearchResult, SearchTarget } from './search-types'

function joinText(parts: ReadonlyArray<string | null | undefined>): string {
    return parts.filter(Boolean).join(' · ')
}

/** Collections open their record in a split pane, so desktop deep-links with `selected`; phones use the detail route. */
function collectionTarget(route: string, detailRoute: string, id: string, listView = false): SearchTarget {
    const view = listView ? 'view=list&' : ''
    return { href: `/${route}?${view}selected=${id}`, phoneHref: `/${detailRoute.replace(':id', id)}` }
}

export function requestResults(requests: readonly Request[]): SearchResult[] {
    return requests.map(request => ({
        id: `request:${request.id}`,
        label: request.title,
        detail: joinText([request.categoryName, request.requestedBy]),
        icon: scheduleItemIcons.request,
        keywords: joinText([request.requestedBy, request.categoryName, request.what]),
        target: collectionTarget(routes.requests, routes.requestsDetail, request.id, true),
    }))
}

export function bookingResults(bookings: readonly Booking[]): SearchResult[] {
    return bookings.map(booking => ({
        id: `booking:${booking.id}`,
        label: booking.title,
        detail: joinText([booking.trackingCode, booking.bookedBy]),
        icon: scheduleItemIcons['equipment-checkout'],
        keywords: joinText([booking.trackingCode, booking.bookedBy, ...booking.items.map(item => `${item.equipmentName} ${item.serialNumber ?? ''}`)]),
        target: collectionTarget(routes.bookings, routes.bookingDetail, booking.id, true),
    }))
}

export function venueBookingResults(bookings: readonly VenueBooking[]): SearchResult[] {
    return bookings.map(booking => ({
        id: `venue-booking:${booking.id}`,
        label: booking.title,
        detail: joinText([booking.trackingCode, booking.venueName]),
        icon: scheduleItemIcons.venue,
        keywords: joinText([booking.trackingCode, booking.requestedBy, booking.venueName, venueBookingEventLabel(booking)]),
        target: collectionTarget(routes.venues, routes.venueBookingDetail, booking.id, true),
    }))
}

export function equipmentResults(equipment: readonly Equipment[]): SearchResult[] {
    return equipment.map(item => ({
        id: `equipment:${item.id}`,
        label: item.name,
        detail: joinText([item.serialNumber, item.location]),
        icon: Package,
        keywords: joinText([item.serialNumber, item.location, item.category]),
        target: collectionTarget(routes.equipment, routes.equipmentDetail, item.id),
    }))
}

export function checklistResults(checklists: readonly Checklist[]): SearchResult[] {
    return checklists.filter(checklist => checklist.kind === 'instance').map(checklist => ({
        id: `checklist:${checklist.id}`,
        label: checklist.name,
        detail: checklist.description,
        icon: TaskList,
        keywords: checklist.description,
        target: collectionTarget(routes.checklists, routes.checklistDetail, checklist.id),
    }))
}

export function streamResults(streams: readonly Stream[]): SearchResult[] {
    return streams.map(stream => {
        const href = `/${routes.streamDetail.replace(':id', stream.id)}`
        return { id: `stream:${stream.id}`, label: stream.title, detail: stream.description, icon: scheduleItemIcons.stream, keywords: stream.description, target: { href } }
    })
}

export function meetingResults(meetings: readonly ZoomMeeting[]): SearchResult[] {
    return meetings.map(meeting => {
        const href = `/${routes.meetingDetail.replace(':id', meeting.id)}`
        return { id: `meeting:${meeting.id}`, label: meeting.topic, detail: meeting.description, icon: VideoCamera, keywords: meeting.description, target: { href } }
    })
}
