import { currentCalendarDateKey, isPastCalendarDay } from '../../../../../apps/request/src/lib/utils'
import { describe, expect, test, vi } from 'vitest'
import type { VenueBookingFormData } from '../../../../../apps/request/src/types/venue-booking'
import { getBookingEquipmentErrors, getBookingStepErrors, getRequestStepErrors, getVenueBookingStepErrors } from '../../../../../apps/request/src/features/public-flow-validation'
import { getEmptyBookingDraft, getEmptyRequestDraft } from '../../../../../apps/request/src/data/submission-draft-values'

const validVenueBooking: VenueBookingFormData = {
  requestedBy: 'A requester',
  venueId: 'venue-1',
  eventId: 'event-1',
  eventOther: '',
  bookingDate: '2026-10-05',
  slotStarts: ['2026-10-05T14:00:00.000Z'],
  recurrence: null,
}

describe('public request server limits', () => {
  test('catches title, requester, detail and flow limits on their owning steps', () => {
    const data = { ...getEmptyRequestDraft(), title: 'x'.repeat(121), requestedBy: 'x'.repeat(201), who: 'x'.repeat(4001), flow: 'x'.repeat(10001) }
    expect(getRequestStepErrors(1, data)).toMatchObject({ title: 'Use 120 characters or fewer.', 'requested-by': 'Use 200 characters or fewer.' })
    expect(getRequestStepErrors(2, data).who).toBe('Use 4,000 characters or fewer.')
    expect(getRequestStepErrors(3, data).flow).toBe('Use 10,000 characters or fewer.')
  })

  test('requires an explicit replacement for a restored unavailable category', () => {
    const data = { ...getEmptyRequestDraft(), title: 'My work', requestedBy: 'Requester', category: 'retired', dueDate: '2030-11-30T14:00' }
    expect(getRequestStepErrors(1, data, ['video']).category).toContain('no longer available')
    expect(getRequestStepErrors(1, { ...data, category: 'video' }, ['video'])).toEqual({})
  })

  test('rejects a new or changed past due date but keeps an already saved one editable', () => {
    const data = { ...getEmptyRequestDraft(), title: 'Overdue work', requestedBy: 'Requester', category: 'video', dueDate: '2020-11-30T14:00' }
    expect(getRequestStepErrors(1, data)).toEqual({ 'due-date-date': 'Choose a date and time in the future.' })
    expect(getRequestStepErrors(1, data, undefined, undefined, Date.parse('2019-01-01T00:00:00Z'))).toEqual({})
    const saved = new Date('2020-11-30T14:00').toISOString()
    expect(getRequestStepErrors(1, data, undefined, saved)).toEqual({})
    expect(getRequestStepErrors(1, { ...data, dueDate: '2020-12-01T14:00' }, undefined, saved)).toEqual({ 'due-date-date': 'Choose a date and time in the future.' })
  })
})

describe('public booking future dates', () => {
  test('flags a past equipment checkout on its owning field before review', () => {
    const data = { ...getEmptyBookingDraft(), title: 'Kit', bookedBy: 'Requester', checkedOutAt: '2020-11-30T14:00', expectedReturnAt: '2099-11-30T15:00' }
    expect(getBookingStepErrors(1, data, Date.parse('2030-01-01'))['checkout-date']).toBe('Choose a date and time in the future.')
  })

  test('rechecks selected venue slots against the current time', () => {
    expect(getVenueBookingStepErrors(1, validVenueBooking, Date.parse('2030-01-01'))['venue-slots']).toBe('Choose time slots in the future.')
    expect(getVenueBookingStepErrors(1, validVenueBooking, Date.parse('2020-01-01'))['venue-slots']).toBeUndefined()
  })
})

test('requires intent for a new request and permits blank intent for an eligible tracking edit', () => {
  const blank = getEmptyBookingDraft()
  expect(getBookingStepErrors(2, blank)).toEqual({ 'booking-equipment': 'Choose equipment or describe other equipment.' })
  expect(getBookingEquipmentErrors(blank, false)).toEqual({})
  expect(getBookingEquipmentErrors({ ...blank, otherEquipment: 'x'.repeat(1001) }, false)).toEqual({ 'booking-equipment': 'Use 1,000 characters or fewer for other equipment.' })
})

describe('venue booking recurrence validation', () => {
  test('requires an ending choice for a repeated booking', () => {
    const errors = getVenueBookingStepErrors(1, {
      ...validVenueBooking,
      recurrence: { custom: false, frequency: 'day', interval: 1, weekdays: [], end: null },
    })

    expect(errors['recurrence-end']).toBe('Choose a valid end for the repeat pattern.')
  })

  test('requires a weekday for a weekly pattern', () => {
    const errors = getVenueBookingStepErrors(1, {
      ...validVenueBooking,
      recurrence: { custom: true, frequency: 'week', interval: 1, weekdays: [], end: { type: 'year_end' } },
    })

    expect(errors.recurrence).toBe('Choose a valid repeat pattern.')
  })

  test('rejects duplicate weekdays in a custom weekly pattern', () => {
    const errors = getVenueBookingStepErrors(1, {
      ...validVenueBooking,
      recurrence: { custom: true, frequency: 'week', interval: 1, weekdays: [1, 1], end: { type: 'year_end' } },
    })

    expect(errors.recurrence).toBe('Choose a valid repeat pattern.')
  })

  test('rejects an end date before the first booking', () => {
    const errors = getVenueBookingStepErrors(1, {
      ...validVenueBooking,
      recurrence: { custom: true, frequency: 'day', interval: 1, weekdays: [], end: { type: 'date', date: '2026-10-04' } },
    })

    expect(errors['recurrence-end']).toBe('Choose a valid end for the repeat pattern.')
  })
})


describe('venue calendar day boundaries', () => {
  test('keeps venue-local today available when the visitor is already on tomorrow', () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-11-18T20:00:00Z'))
    try {
      expect(currentCalendarDateKey('Pacific/Auckland')).toBe('2026-11-19')
      expect(currentCalendarDateKey('America/New_York')).toBe('2026-11-18')
      expect(isPastCalendarDay(new Date(2026, 10, 18), 'America/New_York')).toBe(false)
      expect(isPastCalendarDay(new Date(2026, 10, 17), 'America/New_York')).toBe(true)
    } finally { vi.useRealTimers() }
  })
})
