import { expect, test } from 'vitest'
import type { Booking } from '@moc/types/equipment/booking'
import type { Request } from '@moc/types/requests'
import type { VenueBooking } from '@moc/types/venues'
import { getWorkAttentionCounts } from '../../../../../apps/console/src/features/schedule/work-attention-counts'
import { getNavigationAttention, getNavigationAttentionBadge } from '../../../../../apps/console/src/features/navigation-attention'

const now = new Date('2026-11-20T12:00:00Z')
const request = (status: Request['status'], dueDate: string) => ({ status, dueDate }) as Request
const booking = (status: Booking['status'], checkedOutDate: string, expectedReturnAt: string) => ({ status, checkedOutDate, expectedReturnAt, returnedDate: null }) as Booking
const venue = (status: VenueBooking['status'], startsAt: string) => ({ status, startsAt, occurrences: [{ index: 0, startsAt, endsAt: startsAt }] }) as VenueBooking

test('counts overdue requests, uncollected or unreturned equipment and soon-pending venues', () => {
  const counts = getWorkAttentionCounts({
    requests: [request('in_progress', '2026-11-18'), request('not_started', '2026-11-19'), request('completed', '2026-11-01'), request('in_progress', '2026-11-30')],
    bookings: [booking('booked', '2026-11-20T08:00:00Z', '2026-11-21T08:00:00Z'), booking('checked_out', '2026-11-19T08:00:00Z', '2026-11-20T08:00:00Z'), booking('checked_out', '2026-11-19T08:00:00Z', '2026-11-22T08:00:00Z')],
    venueBookings: [venue('auto', '2026-11-22T09:00:00Z'), venue('auto', '2026-12-30T09:00:00Z'), venue('approved', '2026-11-22T09:00:00Z')],
  }, now)
  expect(counts).toEqual({ requests: 2, bookings: 2, venueBookings: 1, total: 5 })
})

test('empty collections have nothing to flag', () => {
  expect(getWorkAttentionCounts({ requests: [], bookings: [], venueBookings: [] }, now).total).toBe(0)
})

test('maps counts onto the Work section and its three collections', () => {
  const attention = getNavigationAttention({ requests: 2, bookings: 0, venueBookings: 1, total: 3 })
  expect(attention.sections).toEqual({ work: 3 })
  expect(attention.routes).toEqual({ requests: 2, bookings: 0, venues: 1 })
})

test('badge labels state the count and are omitted when nothing needs attention', () => {
  expect(getNavigationAttentionBadge(3)).toEqual({ count: 3, description: '3 need attention' })
  expect(getNavigationAttentionBadge(1)).toEqual({ count: 1, description: '1 needs attention' })
  expect(getNavigationAttentionBadge(0)).toEqual({ count: 0, description: undefined })
  expect(getNavigationAttentionBadge()).toEqual({ count: 0, description: undefined })
})
