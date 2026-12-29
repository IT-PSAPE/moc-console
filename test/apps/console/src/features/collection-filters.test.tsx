import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter } from 'react-router-dom'
import { afterAll, beforeAll, describe, expect, test, vi } from 'vitest'
import type { Booking } from '@moc/types/equipment'
import type { Equipment } from '@moc/types/equipment/equipment'
import type { Request } from '@moc/types/requests'
import type { VenueBooking } from '@moc/types/venues'

vi.mock('../../../../../apps/console/src/lib/workspace-context', () => ({ useWorkspace: () => ({ currentWorkspaceId: 'workspace', role: { can_manage_roles: false } }) }))
vi.mock('../../../../../apps/console/src/features/venues/venue-bookings-provider', () => ({ useVenueBookings: () => ({ state: { at: new Date('2026-11-20T12:00:00Z') } }) }))
vi.mock('../../../../../apps/console/src/features/venues/use-managed-venue-option-resource', () => ({
  useManagedVenueOptions: () => ({ options: [] }),
  useManagedVenueEventOptions: () => ({ options: [] }),
}))
const { useRequestFilters } = await import('../../../../../apps/console/src/features/requests/use-request-filters')
const { useBookingFilters } = await import('../../../../../apps/console/src/features/equipment/use-booking-filters')
const { useEquipmentFilters } = await import('../../../../../apps/console/src/features/equipment/use-equipment-filters')
const { useVenueBookingFilters } = await import('../../../../../apps/console/src/features/venues/use-venue-booking-filters')

function read<T>(url: string, useHook: () => T): T {
  let result: T | undefined
  function Probe() { result = useHook(); return null }
  renderToStaticMarkup(createElement(MemoryRouter, { initialEntries: [url] }, createElement(Probe)))
  return result as T
}

function request(id: string, dueDate: string, status: Request['status'] = 'not_started', createdAt = '2026-01-01T00:00:00Z'): Request {
  return { id, title: id, status, dueDate, createdAt, category: 'event', what: '', who: '' } as Request
}
function booking(id: string, status: Booking['status'], checkedOutDate: string, expectedReturnAt: string, extra: Partial<Booking> = {}): Booking {
  return { id, title: id, bookedBy: 'Alex', trackingCode: `TRK-${id}`, status, checkedOutDate, expectedReturnAt, returnedDate: null, items: [], ...extra } as Booking
}
function item(id: string, name: string, status: Equipment['status']): Equipment {
  return { id, name, serialNumber: id, category: 'camera', status, bookedBy: null, lastActiveDate: '2026-11-0' + id.length } as Equipment
}

function labels({ applied }: { applied: { label: string }[] }): string[] {
  return applied.map(({ label }) => label)
}

// Labels leave the year out only while it is the current one.
beforeAll(() => { vi.useFakeTimers({ now: new Date('2026-11-20T12:00:00Z') }) })
afterAll(() => { vi.useRealTimers() })

describe('request filters', () => {
  const requests = [request('undated', ''), request('later', '2026-12-01'), request('sooner', '2026-11-25'), request('overdue', '2026-11-01')]

  test('default to due date ascending with undated requests last and no active filters', () => {
    const { filtered, applied } = read('/', () => useRequestFilters(requests))
    expect(filtered.map((entry) => entry.id)).toEqual(['overdue', 'sooner', 'later', 'undated'])
    expect(applied).toEqual([])
  })

  test('undated requests stay last when the direction is reversed', () => {
    const { filtered } = read('/?filterScope=workspace&sort=dueDate-desc', () => useRequestFilters(requests))
    expect(filtered.map((entry) => entry.id)).toEqual(['later', 'sooner', 'overdue', 'undated'])
  })

  test('counts each non-default filter group once and ignores search and sort', () => {
    const counted = read('/?filterScope=workspace&category=event&status=completed,archived&start=2026-11-01&end=2026-11-30&q=x&sort=title-asc', () => useRequestFilters(requests))
    expect(labels(counted)).toEqual(['Completed, Archived', 'Type', 'Due 1 Nov – 30 Nov'])
    expect(read('/?filterScope=workspace&q=sooner&sort=createdAt-desc', () => useRequestFilters(requests)).applied).toEqual([])
    expect(labels(read('/?filterScope=workspace&start=2026-11-01', () => useRequestFilters(requests)))).toEqual(['Due from 1 Nov'])
  })
})

describe('booking filters', () => {
  const bookings = [
    booking('collect-later', 'booked', '2026-11-25T09:00:00Z', '2026-11-26T09:00:00Z'),
    booking('return-soon', 'checked_out', '2026-11-10T09:00:00Z', '2026-11-21T09:00:00Z'),
    booking('collect-soon', 'booked', '2026-11-22T09:00:00Z', '2026-11-30T09:00:00Z'),
    booking('done', 'returned', '2026-11-01T09:00:00Z', '2026-11-02T09:00:00Z', { returnedDate: '2026-11-02T10:00:00Z' }),
  ]

  test('default to the next relevant time ascending and hide returned bookings', () => {
    const { filtered, applied } = read('/', () => useBookingFilters(bookings))
    expect(filtered.map((entry) => entry.id)).toEqual(['return-soon', 'collect-soon', 'collect-later'])
    expect(applied).toEqual([])
  })

  test('searches the tracking code and counts a changed status filter', () => {
    expect(read('/?q=trk-done&status=returned', () => useBookingFilters(bookings)).filtered.map((entry) => entry.id)).toEqual(['done'])
    expect(labels(read('/?status=returned', () => useBookingFilters(bookings)))).toEqual(['Returned'])
  })
})

describe('equipment filters', () => {
  const equipment = [item('2', 'Zoom H6', 'booked_out'), item('3', 'Atem Mini', 'maintenance'), item('4', 'Camera', 'available'), item('5', 'Light', 'booked')]

  test('show every status by default, sorted by name', () => {
    const { filtered, applied } = read('/', () => useEquipmentFilters(equipment))
    expect(filtered.map((entry) => entry.name)).toEqual(['Atem Mini', 'Camera', 'Light', 'Zoom H6'])
    expect(applied).toEqual([])
  })

  test('count category and status groups and reset to all statuses', () => {
    const narrowed = read('/?category=camera&status=available', () => useEquipmentFilters(equipment))
    expect(labels(narrowed)).toEqual(['Available', 'Camera'])
    expect(narrowed.filtered.map((entry) => entry.name)).toEqual(['Camera'])
    expect(read('/?status=available,booked,booked_out,maintenance', () => useEquipmentFilters(equipment)).applied).toEqual([])
  })
})

describe('venue booking filters', () => {
  function venue(id: string, status: VenueBooking['status'], startsAt: string): VenueBooking {
    return { id, title: id, status, startsAt, endsAt: startsAt.replace('09', '10'), venueName: 'Hall', requestedBy: 'Alex', trackingCode: id, venueId: 'hall', eventId: null, eventOther: null, occurrences: [{ index: 0, startsAt, endsAt: startsAt.replace('09', '10') }], createdAt: startsAt } as VenueBooking
  }
  const bookings = [venue('later', 'approved', '2026-11-25T09:00:00Z'), venue('pending', 'auto', '2026-11-23T09:00:00Z'), venue('rejected', 'rejected', '2026-11-22T09:00:00Z'), venue('soonest', 'approved', '2026-11-21T09:00:00Z')]

  test('keep approved bookings by default and list the earliest start first', () => {
    const { filtered, applied } = read('/', () => useVenueBookingFilters(bookings))
    expect(filtered.map((entry) => entry.id)).toEqual(['soonest', 'pending', 'later'])
    expect(applied).toEqual([])
  })

  test('count the phase, venue and date groups', () => {
    expect(labels(read('/?filterScope=workspace&phase=booked&venue=hall&start=2026-11-01', () => useVenueBookingFilters(bookings)))).toEqual(['Booked', 'Venue', 'Booked from 1 Nov'])
  })
})
