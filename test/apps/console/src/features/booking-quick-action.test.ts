import { expect, test } from 'vitest'
import type { Booking } from '@moc/types/equipment'
import { getBookingQuickAction, getBookingQuickActionBlock } from '../../../../../apps/console/src/features/equipment/booking-quick-action'

const withItems = { items: [{ id: 'item' }] } as Booking
const empty = { items: [] } as unknown as Booking

test('a booked booking checks out and a checked out booking is marked returned', () => {
  expect(getBookingQuickAction('booked')).toMatchObject({ status: 'checked_out', label: 'Check out', pendingLabel: 'Checking out…' })
  expect(getBookingQuickAction('checked_out')).toMatchObject({ status: 'returned', label: 'Mark returned', pendingLabel: 'Marking returned…' })
  expect(getBookingQuickAction('returned')).toBeNull()
  expect(getBookingQuickAction('archived')).toBeNull()
})

test('check out is blocked until equipment is allocated, and marking returned never is', () => {
  expect(getBookingQuickActionBlock(getBookingQuickAction('booked'), empty)).toBe('Allocate equipment first')
  expect(getBookingQuickActionBlock(getBookingQuickAction('booked'), withItems)).toBeNull()
  expect(getBookingQuickActionBlock(getBookingQuickAction('checked_out'), empty)).toBeNull()
  expect(getBookingQuickActionBlock(null, empty)).toBeNull()
})
