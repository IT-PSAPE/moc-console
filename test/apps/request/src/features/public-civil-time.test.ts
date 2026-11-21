import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import { resolveBrowserDateTimeInput } from '@moc/utils/browser-date-time'
import { getEmptyBookingDraft, getEmptyRequestDraft } from '../../../../../apps/request/src/data/submission-draft-values'
import { getBookingStepErrors, getRequestStepErrors } from '../../../../../apps/request/src/features/public-flow-validation'

const now = Date.parse('2026-11-19T05:00:00Z')
const gap = '2027-03-14T02:30'
const fold = '2027-11-07T01:30'
const original = '2027-11-07T06:30:45.654321Z'
const request = { ...getEmptyRequestDraft(), title: 'Stream', requestedBy: 'Alex', category: 'video' }
const booking = { ...getEmptyBookingDraft(), title: 'Kit', bookedBy: 'Alex' }

beforeEach(() => {
  const options = new Intl.DateTimeFormat().resolvedOptions()
  vi.spyOn(Intl.DateTimeFormat.prototype, 'resolvedOptions').mockReturnValue({ ...options, timeZone: 'America/New_York' })
})
afterEach(() => vi.restoreAllMocks())

describe('browser-local submission schedules', () => {
  test('rejects nonexistent civil times and resolves a corrected time', () => {
    expect(resolveBrowserDateTimeInput(gap)).toBeNull()
    expect(resolveBrowserDateTimeInput('2027-03-14T03:30')).toBe('2027-03-14T07:30:00.000Z')
    expect(getRequestStepErrors(1, { ...request, dueDate: gap })['due-date-time']).toContain('doesn’t exist')
    expect(getBookingStepErrors(1, { ...booking, checkedOutAt: gap, expectedReturnAt: '2027-03-14T06:00' }, now)['checkout-time']).toContain('doesn’t exist')
    expect(getBookingStepErrors(1, { ...booking, checkedOutAt: '2027-03-14T01:00', expectedReturnAt: gap }, now)['expected-return-time']).toContain('doesn’t exist')
  })

  test('focuses whichever input is missing from a partial date and time', () => {
    expect(getRequestStepErrors(1, { ...request, dueDateParts: { date: '2027-03-14', time: '' } })).toHaveProperty('due-date-time')
    expect(getRequestStepErrors(1, { ...request, dueDateParts: { date: '', time: '03:30' } })).toHaveProperty('due-date-date')
  })

  test('preserves the full repeated-hour instant for unchanged fields', () => {
    expect(resolveBrowserDateTimeInput(fold, original)).toBe(original)
    expect(resolveBrowserDateTimeInput(fold)).toBe('2027-11-07T05:30:00.000Z')
    expect(resolveBrowserDateTimeInput('2027-11-07T02:30', original)).toBe('2027-11-07T07:30:00.000Z')
  })

  test('compares the real order of both repeated-hour occurrences', () => {
    const draft = { ...booking, checkedOutAt: fold, expectedReturnAt: '2027-11-07T01:15' }
    const saved = { checkedOutAt: '2027-11-07T05:30:00.000001Z', expectedReturnAt: '2027-11-07T06:15:00.000002Z' }
    expect(getBookingStepErrors(1, draft, now, saved)).toEqual({})
    expect(getBookingStepErrors(1, draft, now)).toEqual({ 'expected-return-date': 'Expected return must be after checkout.' })
  })

  test('orders original microseconds within the same millisecond', () => {
    const draft = { ...booking, checkedOutAt: fold, expectedReturnAt: fold }
    const saved = { checkedOutAt: original, expectedReturnAt: '2027-11-07T06:30:45.654322Z' }
    expect(getBookingStepErrors(1, draft, now, saved)).toEqual({})
  })
})
