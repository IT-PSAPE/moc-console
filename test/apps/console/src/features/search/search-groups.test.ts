import { expect, it } from 'vitest'
import { buildSearchGroups } from '../../../../../../apps/console/src/features/search/search-groups'
import { createActionResults, destinationResults } from '../../../../../../apps/console/src/features/search/search-destinations'
import { resolveSearchShortcut } from '../../../../../../apps/console/src/features/search/search-keyboard'
import { bookingResults, equipmentResults, requestResults, venueBookingResults } from '../../../../../../apps/console/src/features/search/search-results'
import type { Booking } from '../../../../../../packages/types/src/equipment/booking'
import type { Equipment } from '../../../../../../packages/types/src/equipment/equipment'
import type { Request } from '../../../../../../packages/types/src/requests'
import type { VenueBooking } from '../../../../../../packages/types/src/venues'

const access = { canManageMembers: false, canManageScheduledMessages: false, canManageTelegram: false, canManageQuotes: false }
const request = { id: 'r1', title: 'Sunday livestream', categoryName: 'Production', requestedBy: 'Ayanda', what: 'Camera crew' } as Request
const booking = { id: 'b1', title: 'Camera kit', trackingCode: 'EQ-4821', bookedBy: 'Sipho', items: [{ equipmentName: 'Sony FX3', serialNumber: 'SN-991' }] } as Booking
const venueBooking = { id: 'v1', title: 'Youth night', trackingCode: 'VN-1177', venueName: 'Main hall', requestedBy: 'Lerato', eventName: 'Service', eventOther: null } as VenueBooking
const camera = { id: 'e1', name: 'Sony FX3', serialNumber: 'SN-991', location: 'Store room', category: 'camera' } as Equipment

const sources = {
    records: [
        { value: 'Requests', items: requestResults([request]) },
        { value: 'Equipment bookings', items: bookingResults([booking]) },
        { value: 'Venue bookings', items: venueBookingResults([venueBooking]) },
        { value: 'Equipment', items: equipmentResults([camera]) },
    ],
    destinations: destinationResults(access),
    actions: createActionResults({ canCreate: true, canCreateStream: true, canCreateMeeting: false, canManageQuotes: false, canManageScheduledMessages: false }),
}

it('opens on destinations and create actions, never on arbitrary records', () => {
    expect(buildSearchGroups('', sources).map(group => group.value)).toEqual(['Go to', 'Create'])
})

it('finds equipment bookings and venue bookings by tracking code', () => {
    expect(buildSearchGroups('eq-4821', sources)).toEqual([{ value: 'Equipment bookings', items: [expect.objectContaining({ label: 'Camera kit' })] }])
    expect(buildSearchGroups('vn-1177', sources).map(group => group.value)).toEqual(['Venue bookings'])
})

it('finds equipment by serial number and requires every word to match', () => {
    expect(buildSearchGroups('sn-991', sources).map(group => group.value)).toEqual(['Equipment bookings', 'Equipment'])
    expect(buildSearchGroups('sony missing', sources)).toEqual([])
})

it('opens collection records in the split pane on desktop and the detail route on phones', () => {
    expect(requestResults([request])[0].target).toEqual({ href: '/requests?view=list&selected=r1', phoneHref: '/requests/r1' })
    expect(equipmentResults([camera])[0].target).toEqual({ href: '/equipment?selected=e1', phoneHref: '/equipment/e1' })
})

it('lists only create actions the member may run', () => {
    expect(sources.actions.map(action => action.label)).toEqual(['New stream', 'New checklist', 'New checklist template', 'New broadcast', 'New venue'])
    expect(buildSearchGroups('new', sources).find(group => group.value === 'Create')?.items).toHaveLength(5)
})

it('lists permission-filtered destinations from the navigation source', () => {
    const labels = destinationResults(access).map(destination => destination.label)
    expect(labels).toContain('Calendar')
    expect(labels).toContain('Settings')
    expect(labels).not.toContain('Members')
    expect(destinationResults({ ...access, canManageMembers: true }).map(destination => destination.label)).toContain('Members')
})


const key = (value: string, modifiers: Partial<{ altKey: boolean; ctrlKey: boolean; metaKey: boolean }> = {}) => ({ key: value, altKey: false, ctrlKey: false, metaKey: false, ...modifiers })
const idle = { isEditable: false, isMenuOpen: false, isOverlayOpen: false }

it('opens search with Cmd or Ctrl+K, even while typing, but not behind another dialog', () => {
    expect(resolveSearchShortcut(key('k', { metaKey: true }), idle)).toBe('toggle-menu')
    expect(resolveSearchShortcut(key('K', { ctrlKey: true }), { ...idle, isEditable: true })).toBe('toggle-menu')
    expect(resolveSearchShortcut(key('k', { metaKey: true }), { ...idle, isOverlayOpen: true })).toBeNull()
    expect(resolveSearchShortcut(key('k', { metaKey: true }), { ...idle, isMenuOpen: true, isOverlayOpen: true })).toBe('toggle-menu')
})

it('ignores "/" and "?" while typing or while a dialog is open', () => {
    expect(resolveSearchShortcut(key('/'), idle)).toBe('focus-page-search')
    expect(resolveSearchShortcut(key('?'), idle)).toBe('show-shortcuts')
    for (const blocked of [{ isEditable: true }, { isMenuOpen: true }, { isOverlayOpen: true }]) {
        expect(resolveSearchShortcut(key('/'), { ...idle, ...blocked })).toBeNull()
        expect(resolveSearchShortcut(key('?'), { ...idle, ...blocked })).toBeNull()
    }
    expect(resolveSearchShortcut(key('/', { ctrlKey: true }), idle)).toBeNull()
})
