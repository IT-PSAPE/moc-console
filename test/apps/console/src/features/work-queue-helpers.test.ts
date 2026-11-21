import { describe, expect, test } from 'vitest'
import type { Booking } from '@moc/types/equipment'
import { getBookingNextTime } from '../../../../../apps/console/src/features/equipment/booking-next-time'
import { getBookingQuickAction } from '../../../../../apps/console/src/features/equipment/booking-quick-action'
import { getEquipmentBookings } from '../../../../../apps/console/src/features/equipment/equipment-bookings'
import { compareDueDates } from '../../../../../apps/console/src/features/requests/request-due-sort'

function booking(id: string, status: Booking['status'], checkedOutDate: string, equipmentIds: string[]): Booking {
  return { id, title: id, status, checkedOutDate, expectedReturnAt: '2026-12-01T00:00:00Z', returnedDate: null, items: equipmentIds.map((equipmentId) => ({ id: `${id}:${equipmentId}`, equipmentId })) } as Booking
}

describe('due date ordering', () => {
  test('orders by date in either direction and always places missing dates last', () => {
    const dates = ['2026-12-01', '', '2026-11-01', 'garbage']
    expect([...dates].sort((a, b) => compareDueDates(a, b, 1))).toEqual(['2026-11-01', '2026-12-01', '', 'garbage'])
    expect([...dates].sort((a, b) => compareDueDates(a, b, -1))).toEqual(['2026-12-01', '2026-11-01', '', 'garbage'])
    expect(compareDueDates(null, undefined, 1)).toBe(0)
  })
})

describe('booking next time', () => {
  const base = { checkedOutDate: '2026-11-20T09:00:00Z', expectedReturnAt: '2026-11-22T09:00:00Z', returnedDate: null }
  test('is collection for booked, expected return for checked out and the actual return once returned', () => {
    expect(getBookingNextTime({ ...base, status: 'booked' })).toBe(Date.parse('2026-11-20T09:00:00Z'))
    expect(getBookingNextTime({ ...base, status: 'checked_out' })).toBe(Date.parse('2026-11-22T09:00:00Z'))
    expect(getBookingNextTime({ ...base, status: 'returned', returnedDate: '2026-11-21T09:00:00Z' })).toBe(Date.parse('2026-11-21T09:00:00Z'))
    expect(getBookingNextTime({ ...base, status: 'booked', checkedOutDate: 'nope' })).toBe(Number.POSITIVE_INFINITY)
  })
})

describe('booking quick action', () => {
  test('moves booked to checked out and checked out to returned, and offers nothing afterwards', () => {
    expect(getBookingQuickAction('booked')).toMatchObject({ status: 'checked_out', label: 'Check out' })
    expect(getBookingQuickAction('checked_out')).toMatchObject({ status: 'returned', label: 'Mark returned' })
    expect(getBookingQuickAction('returned')).toBeNull()
    expect(getBookingQuickAction('archived')).toBeNull()
  })
})

describe('equipment bookings', () => {
  test('lists current and upcoming bookings holding the item, earliest first', () => {
    const bookings = [
      booking('later', 'booked', '2026-12-05T09:00:00Z', ['cam']),
      booking('other', 'booked', '2026-11-25T09:00:00Z', ['mic']),
      booking('out-now', 'checked_out', '2026-11-18T09:00:00Z', ['cam', 'mic']),
      booking('done', 'returned', '2026-10-01T09:00:00Z', ['cam']),
      booking('archived', 'archived', '2026-10-02T09:00:00Z', ['cam']),
    ]
    expect(getEquipmentBookings(bookings, 'cam').map((entry) => entry.id)).toEqual(['out-now', 'later'])
    expect(getEquipmentBookings(bookings, 'tripod')).toEqual([])
  })
})
