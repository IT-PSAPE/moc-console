import * as React from 'react'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { HookRuntime, createMockReactModule } from '../../../../broadcast/src/features/test-hook-runtime'
import type { VenueBooking } from '../../../../../../packages/types/src/venues'
import { deriveVenueBookingSeriesPhase } from '../../../../../../packages/types/src/venues'

const bookings = [{ id: 'one', status: 'approved', occurrences: [{ index: 0, startsAt: '2026-11-18T10:00:00Z', endsAt: '2026-11-18T11:00:00Z' }] }] as VenueBooking[]
const resource = { data: bookings, error: null, isLoading: false, isInitialLoading: false, load: vi.fn(), updateData: vi.fn(), setDetailData: vi.fn() }
let canUpdate = false
vi.doMock('react', () => ({ ...React, ...createMockReactModule() }))
vi.doMock('react-router-dom', () => ({ useMatch: () => true }))
vi.doMock('../../../../../../apps/console/src/lib/workspace-context', () => ({ useWorkspace: () => ({ currentWorkspaceId: 'one', role: { can_update: canUpdate } }) }))
vi.doMock('../../../../../../apps/console/src/hooks/use-workspace-resource', () => ({ useWorkspaceResource: () => resource }))
const { VenueBookingsProvider } = await import('../../../../../../apps/console/src/features/venues/venue-bookings-provider')
const { useVenueBookingStatusFlags } = await import('../../../../../../apps/console/src/features/venues/use-venue-booking-permissions')
beforeEach(() => {
  vi.useFakeTimers(); vi.setSystemTime(new Date('2026-11-18T09:59:30Z'))
  vi.stubGlobal('window', { setTimeout, clearTimeout, addEventListener: vi.fn(), removeEventListener: vi.fn() })
  canUpdate = false
})
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals() })

test('the actual VenueBookingsProvider advances lifecycle time with a structurally unchanged resource', () => {
  const runtime = new HookRuntime(() => VenueBookingsProvider({ children: null }))
  const before = runtime.render(undefined).props.value.state
  expect(deriveVenueBookingSeriesPhase(bookings[0].status, bookings[0].occurrences, before.at)).toBe('approved')
  vi.advanceTimersByTime(30_000)
  const active = runtime.rerender().props.value.state
  expect(active.bookings).toBe(before.bookings)
  expect(deriveVenueBookingSeriesPhase(bookings[0].status, bookings[0].occurrences, active.at)).toBe('in_progress')
  vi.advanceTimersByTime(60 * 60_000)
  const after = runtime.rerender().props.value.state
  expect(deriveVenueBookingSeriesPhase(bookings[0].status, bookings[0].occurrences, after.at)).toBe('completed')
  runtime.unmount(); expect(vi.getTimerCount()).toBe(0)
})

test.each(['auto', 'approved', 'rejected', 'cancelled'] as const)('viewer has no %s mutation actions; editor retains the valid transitions', (status) => {
  const booking = { ...bookings[0], status }
  const runtime = new HookRuntime(() => useVenueBookingStatusFlags(booking)); runtime.render(undefined)
  expect(runtime.rerender()).toEqual({ canApprove: false, canReject: false, canCancel: false, canRestore: false, canManageBooking: false })
  canUpdate = true
  const flags = runtime.rerender()
  expect(flags.canManageBooking).toBe(true)
  expect(flags.canApprove).toBe(status === 'auto')
  expect(flags.canReject).toBe(status === 'auto' || status === 'approved')
  expect(flags.canCancel).toBe(status === 'auto' || status === 'approved')
  expect(flags.canRestore).toBe(status === 'rejected' || status === 'cancelled')
  runtime.unmount()
})
