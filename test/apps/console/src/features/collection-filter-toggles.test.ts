import { beforeEach, expect, test, vi } from 'vitest'
import { HookRuntime, createMockReactModule } from '../../../broadcast/src/features/test-hook-runtime'

// `rendered` is the location the hook sees until the test commits; `url` is where the router has navigated.
const router = vi.hoisted(() => ({ rendered: new URLSearchParams(), url: new URLSearchParams() }))

vi.mock('react', async importOriginal => ({ ...await importOriginal<typeof import('react')>(), ...createMockReactModule() }))
vi.mock('react-router-dom', () => ({ useSearchParams: () => [router.rendered, (next: URLSearchParams) => { router.url = new URLSearchParams(next) }] }))
vi.mock('../../../../../apps/console/src/lib/workspace-context', () => ({ useWorkspace: () => ({ currentWorkspaceId: 'workspace', role: { can_manage_roles: false } }) }))
vi.mock('@moc/ui/hooks/use-current-time', () => ({ useCurrentTime: () => new Date('2026-11-20T12:00:00Z') }))
vi.mock('../../../../../apps/console/src/features/venues/venue-bookings-provider', () => ({ useVenueBookings: () => ({ state: { at: new Date('2026-11-20T12:00:00Z') } }) }))
vi.mock('../../../../../apps/console/src/features/venues/use-managed-venue-option-resource', () => ({
  useManagedVenueOptions: () => ({ options: [] }),
  useManagedVenueEventOptions: () => ({ options: [] }),
}))

const { useRequestFilters } = await import('../../../../../apps/console/src/features/requests/use-request-filters')
const { useBookingFilters } = await import('../../../../../apps/console/src/features/equipment/use-booking-filters')
const { useEquipmentFilters } = await import('../../../../../apps/console/src/features/equipment/use-equipment-filters')
const { useVenueBookingFilters } = await import('../../../../../apps/console/src/features/venues/use-venue-booking-filters')

function seed(search: string) {
  router.rendered = new URLSearchParams(search)
  router.url = new URLSearchParams(search)
}

function selected(key: string): string[] {
  return (router.url.get(key) ?? '').split(',').filter(Boolean).sort()
}

beforeEach(() => seed(''))

test('two request status toggles before a commit keep both', () => {
  const hook = new HookRuntime(() => useRequestFilters([]))
  const { toggleStatus } = hook.render(undefined)
  toggleStatus('completed')
  toggleStatus('archived')
  expect(router.url.get('filterScope')).toBe('workspace')
  expect(selected('status')).toEqual(['archived', 'completed', 'in_progress', 'not_started'])
  hook.unmount()
})

test('a request status toggled on then off before a commit returns to the default', () => {
  const hook = new HookRuntime(() => useRequestFilters([]))
  const { toggleStatus } = hook.render(undefined)
  toggleStatus('completed')
  toggleStatus('completed')
  expect(router.url.get('status')).toBeNull()
  hook.unmount()
})

test('request toggles build on the filters already in the rendered location', () => {
  seed('filterScope=workspace&status=completed')
  const hook = new HookRuntime(() => useRequestFilters([]))
  const { toggleStatus } = hook.render(undefined)
  toggleStatus('archived')
  toggleStatus('completed')
  expect(selected('status')).toEqual(['archived'])
  hook.unmount()
})

test('request toggles drop filters left over from another workspace once', () => {
  seed('filterScope=other&status=completed')
  const hook = new HookRuntime(() => useRequestFilters([]))
  const { toggleStatus } = hook.render(undefined)
  toggleStatus('archived')
  toggleStatus('completed')
  expect(router.url.get('filterScope')).toBe('workspace')
  expect(selected('status')).toEqual(['archived', 'completed', 'in_progress', 'not_started'])
  hook.unmount()
})

test('equipment status and category toggles before a commit keep every change', () => {
  const hook = new HookRuntime(() => useEquipmentFilters([]))
  const { toggleStatus, toggleCategory } = hook.render(undefined)
  toggleStatus('maintenance')
  toggleCategory('camera')
  toggleStatus('booked')
  expect(selected('status')).toEqual(['available', 'booked_out'])
  expect(selected('category')).toEqual(['camera'])
  hook.unmount()
})

test('two booking status toggles before a commit keep both', () => {
  const hook = new HookRuntime(() => useBookingFilters([]))
  const { toggleStatus } = hook.render(undefined)
  toggleStatus('returned')
  toggleStatus('archived')
  expect(selected('status')).toEqual(['archived', 'booked', 'checked_out', 'returned'])
  hook.unmount()
})

test('two venue booking phase toggles before a commit keep both', () => {
  const hook = new HookRuntime(() => useVenueBookingFilters([]))
  const { togglePhase } = hook.render(undefined)
  togglePhase('completed')
  togglePhase('cancelled')
  expect(selected('phase')).toEqual(['approved', 'booked', 'cancelled', 'completed', 'in_progress'])
  hook.unmount()
})

const lateBooking = { id: 'late', title: 'Late', trackingCode: 'A', bookedBy: 'Sam', items: [], status: 'booked', checkedOutDate: '2026-11-20T08:00:00Z', expectedReturnAt: '2026-11-21T08:00:00Z', returnedDate: null }
const onTimeBooking = { ...lateBooking, id: 'on-time', title: 'On time', checkedOutDate: '2026-11-25T08:00:00Z', expectedReturnAt: '2026-11-26T08:00:00Z' }
const returnedBooking = { ...lateBooking, id: 'returned', title: 'Returned', status: 'returned', returnedDate: '2026-11-19T08:00:00Z' }
const occurrence = (startsAt: string) => ({ index: 0, startsAt, endsAt: startsAt })
const soonVenue = { id: 'soon', title: 'Soon', venueName: 'Hall', requestedBy: 'Sam', trackingCode: 'B', status: 'auto', startsAt: '2026-11-22T09:00:00Z', endsAt: '2026-11-22T10:00:00Z', createdAt: '2026-11-01T00:00:00Z', occurrences: [occurrence('2026-11-22T09:00:00Z')] }
const laterVenue = { ...soonVenue, id: 'later', title: 'Later', startsAt: '2026-12-22T09:00:00Z', occurrences: [occurrence('2026-12-22T09:00:00Z')] }

test('the booking attention scope keeps only bookings that need attention and is URL-backed', () => {
  seed('workView=attention')
  const hook = new HookRuntime(() => useBookingFilters([lateBooking, onTimeBooking, returnedBooking] as never))
  const result = hook.render(undefined)
  expect(result.filters.scope).toBe('attention')
  expect(result.filtered.map(booking => booking.id)).toEqual(['late'])
  result.setScope('all')
  expect(router.url.has('workView')).toBe(false)
  result.setScope('attention')
  expect(router.url.get('workView')).toBe('attention')
  hook.unmount()
})

test('booking Show all lifts only the default status filter and Reset clears the scope', () => {
  seed('')
  const hook = new HookRuntime(() => useBookingFilters([returnedBooking] as never))
  const result = hook.render(undefined)
  expect(result.filtered).toEqual([])
  expect(result.hidesByDefault).toBe(true)
  result.showAll()
  expect(selected('status')).toEqual(['archived', 'booked', 'checked_out', 'returned'])
  seed('workView=attention&q=late')
  const narrowed = new HookRuntime(() => useBookingFilters([returnedBooking] as never)).render(undefined)
  expect(narrowed.hidesByDefault).toBe(false)
  expect(narrowed.hasResultFilters).toBe(true)
  narrowed.reset()
  expect(router.url.has('workView')).toBe(false)
  hook.unmount()
})

test('the venue booking attention scope keeps only bookings awaiting approval soon', () => {
  seed('filterScope=workspace&workView=attention')
  const hook = new HookRuntime(() => useVenueBookingFilters([soonVenue, laterVenue] as never))
  const result = hook.render(undefined)
  expect(result.filters.scope).toBe('attention')
  expect(result.filtered.map(booking => booking.id)).toEqual(['soon'])
  expect(result.calendarEvents.map(event => event.data?.id)).toEqual(['soon'])
  hook.unmount()
})

test('venue Show all lifts the default phase filter only when nothing else narrows the list', () => {
  seed('')
  const cancelled = { ...soonVenue, status: 'cancelled' }
  const hook = new HookRuntime(() => useVenueBookingFilters([cancelled] as never))
  const result = hook.render(undefined)
  expect(result.filtered).toEqual([])
  expect(result.hidesByDefault).toBe(true)
  result.showAll()
  expect(selected('phase')).toEqual(['approved', 'booked', 'cancelled', 'completed', 'in_progress', 'rejected'])
  hook.unmount()
})

test('request Show all lifts the default status filter', () => {
  seed('')
  const hook = new HookRuntime(() => useRequestFilters([]))
  hook.render(undefined).showAll()
  expect(selected('status')).toEqual(['archived', 'completed', 'in_progress', 'not_started'])
  hook.unmount()
})
