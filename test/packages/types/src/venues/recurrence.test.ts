import { describe, expect, test } from 'vitest'
import { formatVenueRecurrenceSummary } from '../../../../../packages/types/src/venues/recurrence'
import type { VenueRecurrence } from '../../../../../packages/types/src/venues/recurrence'

const weekly: VenueRecurrence = { custom: false, frequency: 'week', interval: 1, weekdays: [3], end: null }

describe('formatVenueRecurrenceSummary', () => {
  test('says the count once for a series that ends after a number of occurrences', () => {
    expect(formatVenueRecurrenceSummary({ ...weekly, end: { type: 'count', count: 6 } }, 6)).toBe('6 occurrences')
  })

  test('adds the occurrence count to date and year-end limits', () => {
    expect(formatVenueRecurrenceSummary({ ...weekly, end: { type: 'date', date: '2026-12-16' } }, 4)).toBe('4 occurrences · Until 2026-12-16')
    expect(formatVenueRecurrenceSummary({ ...weekly, end: { type: 'year_end' } }, 1)).toBe('1 occurrence · Until the end of the year')
  })

  test('returns nothing for one-off bookings and open-ended series', () => {
    expect(formatVenueRecurrenceSummary(null, 1)).toBeNull()
    expect(formatVenueRecurrenceSummary(weekly, 12)).toBeNull()
  })
})
