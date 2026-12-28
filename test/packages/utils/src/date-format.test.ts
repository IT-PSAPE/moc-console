import { describe, expect, test } from 'vitest'
import { formatDate, formatDateOrDateTime, formatDateTime, formatDuration, formatLongDate, formatShortDate, formatTime, getRelativeDayLabel } from '../../../../packages/utils/src/date-format'
import { formatDateTimeRange, formatTimeRange } from '../../../../packages/utils/src/date-format-range'

const now = new Date('2026-11-21T12:00:00Z')
const options = { timeZone: 'UTC', now }

describe('date and time format', () => {
    test('renders 24-hour zero-padded times', () => {
        expect(formatTime('2026-11-22T09:00:00Z', options)).toBe('09:00')
        expect(formatTime('2026-11-22T00:05:00Z', options)).toBe('00:05')
        expect(formatTime('2026-11-22T20:00:00Z', options)).toBe('20:00')
    })

    test('renders short dates and adds the year only outside the current year', () => {
        expect(formatDate('2026-11-22T09:00:00Z', options)).toBe('Sun 22 Nov')
        expect(formatShortDate('2026-11-22T09:00:00Z', options)).toBe('22 Nov')
        expect(formatDate('2027-01-02T09:00:00Z', options)).toBe('Sat 2 Jan 2027')
        expect(formatDateTime('2026-09-02T14:30:00Z', options)).toBe('Wed 2 Sep, 14:30')
        expect(formatLongDate('2026-11-22T09:00:00Z', options)).toBe('Sunday 22 November 2026')
    })

    test('uses the requested time zone for the day and the year', () => {
        expect(formatDateTime('2026-11-22T23:30:00Z', { ...options, timeZone: 'Africa/Johannesburg' })).toBe('Mon 23 Nov, 01:30')
        expect(formatDate('2026-12-31T23:30:00Z', { timeZone: 'Pacific/Auckland', now })).toBe('Fri 1 Jan 2027')
    })

    test('keeps civil dates in place while localizing timestamps', () => {
        const westernZone = { ...options, timeZone: 'America/Los_Angeles' }
        expect(formatDateOrDateTime('2026-11-22', westernZone)).toBe('Sun 22 Nov')
        expect(formatDateOrDateTime('2026-11-22T00:00:00Z', westernZone)).toBe('Sat 21 Nov, 16:00')
        expect(formatDateOrDateTime(null, { ...westernZone, fallback: 'No date' })).toBe('No date')
        expect(formatDateOrDateTime('2027-01-01', { timeZone: 'Africa/Johannesburg', now: new Date('2026-12-31T22:00:00Z') })).toBe('Fri 1 Jan')
    })

    test('names the time zone only when asked', () => {
        expect(formatDateTime('2026-11-22T09:00:00Z', { ...options, timeZone: 'Africa/Johannesburg', showZone: true })).toBe('Sun 22 Nov, 11:00 GMT+2')
        expect(formatDateTime('2026-11-22T09:00:00Z', { ...options, timeZone: 'Africa/Johannesburg' })).toBe('Sun 22 Nov, 11:00')
    })

    test('writes durations the way people say them', () => {
        expect([0, 45, 60, 90, 1440].map(formatDuration)).toEqual(['0 min', '45 min', '1 h', '1 h 30 min', '24 h'])
    })

    test('collapses same-day ranges and spells out multi-day ranges', () => {
        expect(formatTimeRange('2026-11-27T07:00:00Z', '2026-11-27T13:00:00Z', options)).toBe('07:00–13:00')
        expect(formatDateTimeRange('2026-11-27T07:00:00Z', '2026-11-27T13:00:00Z', options)).toBe('27 Nov, 07:00–13:00')
        expect(formatDateTimeRange('2026-11-21T14:00:00Z', '2026-11-23T12:00:00Z', options)).toBe('21 Nov 14:00 → 23 Nov 12:00')
        expect(formatDateTimeRange('2026-11-27T07:00:00Z', null, options)).toBe('Fri 27 Nov, 07:00')
    })

    test('labels relative days and falls back for missing values', () => {
        expect(getRelativeDayLabel('2026-11-21T23:00:00Z', options)).toBe('Today')
        expect(getRelativeDayLabel('2026-11-22T01:00:00Z', options)).toBe('Tomorrow')
        expect(getRelativeDayLabel('2026-11-20T01:00:00Z', options)).toBe('Yesterday')
        expect(getRelativeDayLabel('2026-11-25T01:00:00Z', options)).toBeNull()
        expect(formatDateTime(null, options)).toBe('Not set')
        expect(formatTime('nonsense', { ...options, fallback: '' })).toBe('')
    })
})
