import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { getScheduleAgendaGroups, getScheduleEventItem, getScheduleSearchGroups } from '../../../../../apps/console/src/features/schedule/schedule-agenda'
import type { CalendarEvent } from '../../../../../packages/ui/src/components/display/calendar-types'
import type { ScheduleEvent } from '../../../../../apps/console/src/features/schedule/schedule-types'
import type { WorkAttention } from '../../../../../apps/console/src/features/schedule/work-attention'

const notReturned = (at: Date): WorkAttention => ({ kind: 'equipment-not-returned', label: 'Not returned', at, allDay: false, overdue: true })

const today = new Date(2026, 9, 16, 12)
const options = {
  categories: [{ value: 'photo', label: 'Photography' }],
  venues: [{ value: 'studio', label: 'Studio A' }],
  venueEvents: [{ value: 'training', label: 'Training' }],
}
function event(id: string, date: Date, timing: Partial<CalendarEvent<ScheduleEvent>> = {}, detail: Partial<ScheduleEvent> = {}): CalendarEvent<ScheduleEvent> {
  return { id, date, label: id, data: { id, type: 'request', kind: 'request', title: id, href: `/requests/${id}`, category: 'photo', ...detail }, ...timing }
}

describe('agenda presentation', () => {
  beforeEach(() => { vi.useFakeTimers({ toFake: ['Date'] }); vi.setSystemTime(today) })
  afterEach(() => { vi.useRealTimers() })

  it('builds readable event details for request, venue, and equipment events', () => {
    const request = getScheduleEventItem(event('request', new Date(2026, 9, 16, 11)), options)
    const venue = getScheduleEventItem(event('venue', new Date(2026, 9, 16, 8, 45), { endDate: new Date(2026, 9, 16, 10) }, { type: 'venue', kind: 'venue', venueId: 'studio', eventId: 'training', href: '/venues/booking-1' }), options)
    const collection = getScheduleEventItem(event('collection', new Date(2026, 9, 16, 9), {}, { type: 'equipment', kind: 'equipment-checkout' }), options)
    const returnItem = getScheduleEventItem(event('return', new Date(2026, 9, 16, 16), {}, { type: 'equipment', kind: 'equipment-return' }), options)

    expect(request).toMatchObject({ kind: 'request', detail: 'Request · Photography', timeLabel: '11:00', href: '/requests/request' })
    expect(venue).toMatchObject({ kind: 'venue', detail: 'Venue booking · Studio A · Training', timeLabel: '08:45–10:00', href: '/venues/booking-1' })
    expect(collection).toMatchObject({ kind: 'equipment-checkout', detail: 'Equipment collection', timeLabel: '09:00' })
    expect(returnItem).toMatchObject({ kind: 'equipment-return', detail: 'Equipment return', timeLabel: '16:00' })
  })

  it('returns no event item when the calendar event has no linked data', () => {
    expect(getScheduleEventItem({ date: today, label: 'Unlinked event' }, options)).toBeNull()
  })

  it('groups dates in order, marks today and overdue work, and sorts all-day items before timed items', () => {
    const groups = getScheduleAgendaGroups([
      event('later', new Date(2026, 9, 16, 15)),
      event('tomorrow', new Date(2026, 9, 17, 9)),
      event('earlier', new Date(2026, 9, 16, 9)),
      event('all-day', new Date(2026, 9, 16), { allDay: true }),
      event('late-return', new Date(2026, 9, 15), { allDay: true, color: 'orange' }, { type: 'equipment', kind: 'equipment-return', attention: notReturned(new Date(2026, 9, 15)) }),
    ], options, today)
    expect(groups.map(group => group.relativeLabel)).toEqual([undefined, 'Today', undefined])
    expect(groups[0]).toMatchObject({ key: 'overdue', label: 'Overdue' })
    expect(groups[1].items.map(item => item.id)).toEqual(['all-day', 'earlier', 'later'])
    expect(groups[1].items[0].timeLabel).toBe('All day')
    expect(groups[0].items[0].detail).toContain('Equipment return')
  })

  it('combines overdue dates into one chronological list with dates retained on every item', () => {
    const groups = getScheduleAgendaGroups([
      event('recent-overdue', new Date(2026, 9, 15, 14)),
      event('today', new Date(2026, 9, 16, 9)),
      event('older-overdue', new Date(2026, 9, 12, 11)),
    ], options, today)
    expect(groups).toHaveLength(2)
    expect(groups[0].key).toBe('overdue')
    expect(groups[1].relativeLabel).toBe('Today')
    expect(groups[0].items.map(item => item.id)).toEqual(['older-overdue', 'recent-overdue'])
    expect(groups[0].items[0].detail).toBe('Mon 12 Oct · Request · Photography')
    expect(groups[0].items[1].detail).toBe('Thu 15 Oct · Request · Photography')
    expect(groups[0].items[0].accessibleLabel).toContain('Mon 12 Oct')
    expect(groups[1].items[0].detail).toBe('Request · Photography')
  })

  it('uses configured labels and real venue start/end times without changing destination links', () => {
    const groups = getScheduleAgendaGroups([
      event('venue', new Date(2026, 9, 16, 8, 45), { endDate: new Date(2026, 9, 16, 10), color: 'purple' }, { type: 'venue', kind: 'venue', venueId: 'studio', eventId: 'training', href: '/venues/booking-1' }),
      event('request', new Date(2026, 9, 16, 11)),
    ], options, today)
    expect(groups[0].items[0]).toMatchObject({ timeLabel: '08:45–10:00', detail: 'Venue booking · Studio A · Training', href: '/venues/booking-1', color: 'purple' })
    expect(groups[0].items[1].detail).toBe('Request · Photography')
    expect(groups[0].items[1].timeLabel).toBe('11:00')
  })

  it('names the end date for overnight bookings and ignores events without a linked item', () => {
    const groups = getScheduleAgendaGroups([
      event('overnight', new Date(2026, 9, 16, 22), { endDate: new Date(2026, 9, 17, 1) }),
      { date: today, label: 'Unlinked event' },
    ], options, today)
    expect(groups[0].items).toHaveLength(1)
    expect(groups[0].items[0].timeLabel).toBe('22:00 → 17 Oct 01:00')
    expect(getScheduleAgendaGroups([], options, today)).toEqual([])
  })

  it('puts overdue work from today into the Overdue group with its compact reason', () => {
    const groups = getScheduleAgendaGroups([
      event('upcoming', new Date(2026, 9, 16, 15)),
      event('unreturned', new Date(2026, 9, 16, 7), { color: 'red', overdue: true }, { type: 'equipment', kind: 'equipment-return', attention: notReturned(new Date(2026, 9, 16, 7)) }),
    ], options, today)
    expect(groups.map(group => group.key)).toEqual(['overdue', '2026-9-16'])
    expect(groups[0]).toMatchObject({ label: 'Overdue', tone: 'error' })
    expect(groups[0].items[0]).toMatchObject({ id: 'unreturned', color: 'red', attention: 'Not returned · due 07:00' })
    expect(groups[0].items[0].detail).toBe('Equipment return')
    expect(groups[0].items[0].accessibleLabel).toContain('Not returned · due 07:00')
    expect(groups[1].items.map(item => item.id)).toEqual(['upcoming'])
  })

  it('lists search results across all dates: overdue, then upcoming ascending, then earlier days newest first', () => {
    const groups = getScheduleSearchGroups([
      event('last-year', new Date(2025, 5, 3, 9)),
      event('last-week', new Date(2026, 9, 9, 9)),
      event('next-month', new Date(2026, 10, 20, 9)),
      event('tomorrow', new Date(2026, 9, 17, 9)),
      event('unreturned', new Date(2026, 9, 14, 7), { color: 'red', overdue: true }, { type: 'equipment', kind: 'equipment-return', attention: notReturned(new Date(2026, 9, 14, 7)) }),
    ], options, today)
    expect(groups.map(group => group.items[0].id)).toEqual(['unreturned', 'tomorrow', 'next-month', 'last-week', 'last-year'])
    expect(groups[0]).toMatchObject({ key: 'overdue', tone: 'error' })
    expect(groups.slice(1).every(group => group.tone === undefined)).toBe(true)
    expect(getScheduleSearchGroups([], options, today)).toEqual([])
  })
})
