import { beforeEach, expect, test, vi } from 'vitest'
import { HookRuntime, createMockReactModule } from '../../../broadcast/src/features/test-hook-runtime'

// `rendered` is the location the hook sees until the test commits; `url` is where the router has navigated.
const router = vi.hoisted(() => ({ rendered: new URLSearchParams(), url: new URLSearchParams() }))

vi.mock('react', async importOriginal => ({ ...await importOriginal<typeof import('react')>(), ...createMockReactModule() }))
vi.mock('react-router-dom', () => ({ useSearchParams: () => [router.rendered, (next: URLSearchParams) => { router.url = new URLSearchParams(next) }] }))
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
