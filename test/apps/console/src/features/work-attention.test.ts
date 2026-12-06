import { describe, expect, test } from 'vitest'
import { getAttentionReason, getBookingAttention, getRequestAttention, getVenueApprovalAttention } from '../../../../../apps/console/src/features/schedule/work-attention'

const now = new Date('2026-11-20T12:00:00Z')

describe('request attention', () => {
  test('a date-only request is overdue once its day has ended in the display timezone', () => {
    expect(getRequestAttention({ status: 'in_progress', dueDate: '2026-11-20' }, now, 'UTC')).toBeNull()
    expect(getRequestAttention({ status: 'in_progress', dueDate: '2026-11-19' }, now, 'UTC')).toMatchObject({ kind: 'request-overdue', label: 'Overdue', overdue: true, allDay: true })
    expect(getRequestAttention({ status: 'in_progress', dueDate: '2026-11-20' }, new Date('2026-11-20T21:00:00Z'), 'Africa/Nairobi')).not.toBeNull()
  })

  test('a timed request is overdue after its instant and finished or archived requests never are', () => {
    expect(getRequestAttention({ status: 'not_started', dueDate: '2026-11-20T11:59:00Z' }, now, 'UTC')?.allDay).toBe(false)
    expect(getRequestAttention({ status: 'not_started', dueDate: '2026-11-20T12:01:00Z' }, now, 'UTC')).toBeNull()
    expect(getRequestAttention({ status: 'completed', dueDate: '2026-11-01' }, now, 'UTC')).toBeNull()
    expect(getRequestAttention({ status: 'archived', dueDate: '2026-11-01' }, now, 'UTC')).toBeNull()
    expect(getRequestAttention({ status: 'in_progress', dueDate: 'not-a-date' }, now, 'UTC')).toBeNull()
    expect(getRequestAttention({ status: 'in_progress', dueDate: '' }, now, 'UTC')).toBeNull()
  })
})

describe('booking attention', () => {
  const booking = { checkedOutDate: '2026-11-20T09:00:00Z', expectedReturnAt: '2026-11-20T17:00:00Z', returnedDate: null }

  test('booked past its collection time is not collected; checked out past its return is not returned', () => {
    expect(getBookingAttention({ ...booking, status: 'booked' }, now)).toMatchObject({ kind: 'equipment-not-collected', label: 'Not collected' })
    expect(getBookingAttention({ ...booking, status: 'checked_out', expectedReturnAt: '2026-11-20T07:00:00Z' }, now)).toMatchObject({ kind: 'equipment-not-returned', label: 'Not returned' })
  })

  test('on-time, returned and archived bookings need no attention', () => {
    expect(getBookingAttention({ ...booking, status: 'checked_out' }, now)).toBeNull()
    expect(getBookingAttention({ ...booking, status: 'booked', checkedOutDate: '2026-11-20T13:00:00Z' }, now)).toBeNull()
    expect(getBookingAttention({ ...booking, status: 'returned', returnedDate: '2026-11-20T10:00:00Z' }, now)).toBeNull()
    expect(getBookingAttention({ ...booking, status: 'archived', checkedOutDate: '2026-01-01T00:00:00Z' }, now)).toBeNull()
  })
})

describe('venue approval attention', () => {
  const occurrence = (startsAt: string) => ({ index: 0, startsAt, endsAt: startsAt })

  test('only pending bookings starting within seven days need approval', () => {
    const base = { status: 'auto' as const, startsAt: '2026-11-22T09:00:00Z', occurrences: [occurrence('2026-11-22T09:00:00Z')] }
    expect(getVenueApprovalAttention(base, now)).toMatchObject({ kind: 'venue-awaiting-approval', label: 'Needs approval', overdue: false })
    expect(getVenueApprovalAttention({ ...base, status: 'approved' }, now)).toBeNull()
    expect(getVenueApprovalAttention({ ...base, occurrences: [occurrence('2026-11-27T11:59:00Z')] }, now)).not.toBeNull()
    expect(getVenueApprovalAttention({ ...base, occurrences: [occurrence('2026-11-27T12:01:00Z')] }, now)).toBeNull()
    expect(getVenueApprovalAttention({ ...base, occurrences: [occurrence('2026-11-20T08:00:00Z')] }, now)).toBeNull()
  })

  test('a series uses its next upcoming occurrence and falls back to the booking start', () => {
    const series = { status: 'auto' as const, startsAt: '2026-11-01T09:00:00Z', occurrences: [occurrence('2026-11-01T09:00:00Z'), occurrence('2026-11-23T09:00:00Z')] }
    expect(getVenueApprovalAttention(series, now)?.at.toISOString()).toBe('2026-11-23T09:00:00.000Z')
    expect(getVenueApprovalAttention({ status: 'auto', startsAt: '2026-11-21T09:00:00Z', occurrences: [] }, now)).not.toBeNull()
  })
})

describe('attention reasons', () => {
  test('are compact and use the shared 24-hour formats', () => {
    const request = getRequestAttention({ status: 'in_progress', dueDate: '2026-11-20' }, new Date('2026-11-21T08:00:00Z'), 'UTC')!
    expect(getAttentionReason(request, new Date('2026-11-21T08:00:00Z'), 'UTC')).toBe('Overdue · due Fri 20 Nov')
    const today = getBookingAttention({ status: 'checked_out', checkedOutDate: '2026-11-19T09:00:00Z', expectedReturnAt: '2026-11-20T07:00:00Z', returnedDate: null }, now)!
    expect(getAttentionReason(today, now, 'UTC')).toBe('Not returned · due 07:00')
    const earlier = getBookingAttention({ status: 'checked_out', checkedOutDate: '2026-11-17T09:00:00Z', expectedReturnAt: '2026-11-18T17:00:00Z', returnedDate: null }, now)!
    expect(getAttentionReason(earlier, now, 'UTC')).toBe('Not returned · due Wed 18 Nov, 17:00')
    const venue = getVenueApprovalAttention({ status: 'auto', startsAt: '2026-11-23T09:00:00Z', occurrences: [] }, now)!
    expect(getAttentionReason(venue, now, 'UTC')).toBe('Needs approval · starts Mon 23 Nov, 09:00')
  })
})
