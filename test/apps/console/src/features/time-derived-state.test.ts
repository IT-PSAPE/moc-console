import * as React from 'react'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { HookRuntime, createMockReactModule } from '../../../broadcast/src/features/test-hook-runtime'
import type { Request } from '../../../../../packages/types/src/requests'
import type { ZoomMeeting } from '../../../../../packages/types/src/streams/zoom'

const actions = { loadActiveRequests: vi.fn(), retryActiveRequests: vi.fn(), retryCategories: vi.fn(), loadBookings: vi.fn(), retryBookings: vi.fn() }
const completed = { id: 'completed', title: 'Completed', dueDate: '2026-11-18', category: 'crew', status: 'completed' } as Request
const requests = [completed, { ...completed, id: 'open', status: 'not_started' } as Request]
const emptyBookings: never[] = []
const categories: never[] = []
const venues = { options: [], load: vi.fn(), isInitialLoading: false, isLoading: false, error: null }
const params = new URLSearchParams('workScope=one&view=agenda')
const setParams = vi.fn()
vi.doMock('react', () => ({ ...React, ...createMockReactModule(), useId: () => 'work-calendar' }))
vi.doMock('react-router-dom', () => ({ useSearchParams: () => [params, setParams] }))
vi.doMock('../../../../../apps/console/src/lib/workspace-context', () => ({ useWorkspace: () => ({ currentWorkspaceId: 'one' }) }))
vi.doMock('../../../../../apps/console/src/lib/auth-context', () => ({ useAuth: () => ({ user: { id: 'user' } }) }))
vi.doMock('../../../../../apps/console/src/hooks/use-view-query', () => ({ useViewQuery: () => ['attention', vi.fn()] }))
vi.doMock('../../../../../apps/console/src/hooks/use-workspace-resource', () => ({ useWorkspaceResource: () => ({ data: [], load: vi.fn(), isLoading: false, isInitialLoading: false, error: null }) }))
vi.doMock('../../../../../apps/console/src/features/requests/request-provider', () => ({ useRequests: () => ({ state: { activeRequests: requests, requestCategories: categories }, actions }) }))
vi.doMock('../../../../../apps/console/src/features/equipment/equipment-provider', () => ({ useEquipment: () => ({ state: { bookings: emptyBookings }, actions }) }))
vi.doMock('../../../../../apps/console/src/features/venues/venue-bookings-provider', () => ({ useVenueBookings: () => ({ state: { bookings: emptyBookings }, actions }) }))
vi.doMock('../../../../../apps/console/src/features/venues/use-managed-venue-option-resource', () => ({ useManagedVenueOptions: () => venues, useManagedVenueEventOptions: () => venues }))
vi.doMock('../../../../../apps/console/src/features/preferences/user-preferences-provider', () => ({ useUserPreferences: () => ({ state: { defaultCalendarView: 'agenda' }, actions: { retry: vi.fn() } }) }))
const { useSchedule } = await import('../../../../../apps/console/src/features/schedule/use-schedule')
const { useRequestWorkView } = await import('../../../../../apps/console/src/features/requests/use-request-work-view')
const { useZoomMeetingFilters } = await import('../../../../../apps/console/src/features/streams/use-zoom-meeting-filters')
const { useCurrentTime } = await import('../../../../../packages/ui/src/hooks/use-current-time')

beforeEach(() => {
  vi.useFakeTimers(); vi.setSystemTime(new Date('2026-11-18T23:59:30Z'))
  vi.stubGlobal('window', { setTimeout, clearTimeout, matchMedia: () => ({ matches: false, addEventListener: vi.fn(), removeEventListener: vi.fn() }), addEventListener: vi.fn(), removeEventListener: vi.fn() })
})
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals() })

test('agenda and implicit Today follow midnight with unchanged records and query parameters', () => {
  const runtime = new HookRuntime(useSchedule); runtime.render(undefined)
  const before = runtime.rerender()
  expect(before.state.date.getDate()).toBe(18)
  expect(before.state.agendaGroups.find(group => group.relativeLabel === 'Today')?.items).toHaveLength(2)
  vi.advanceTimersByTime(60_000)
  const after = runtime.rerender()
  expect(after.state.date.getDate()).toBe(19)
  expect(after.state.events.map(event => event.data?.id)).toEqual(['open'])
  expect(after.state.agendaGroups.map(group => group.key)).toEqual(['overdue'])
  runtime.unmount()
})

test('request attention view refreshes at midnight with unchanged input data', () => {
  const runtime = new HookRuntime(() => useRequestWorkView(requests)); runtime.render(undefined)
  expect(runtime.rerender().state.visibleRequests).toEqual([])
  vi.advanceTimersByTime(60_000)
  expect(runtime.rerender().state.visibleRequests.map(request => request.id)).toEqual(['open'])
  runtime.unmount()
})

test('Zoom past filter changes at the minute boundary without a network change', () => {
  const meetings = [{ id: 'meeting', startTime: '2026-11-19T00:00:00Z', recurrenceType: 'none' } as ZoomMeeting]
  const runtime = new HookRuntime(() => useZoomMeetingFilters(meetings)); runtime.render(undefined)
  expect(runtime.rerender().filtered).toHaveLength(1)
  vi.advanceTimersByTime(90_000)
  expect(runtime.rerender().filtered).toEqual([])
  runtime.unmount()
})

test('day precision remains stable within a day and focus catches suspended time', () => {
  vi.setSystemTime(new Date('2026-11-18T10:00:30Z'))
  const runtime = new HookRuntime(() => useCurrentTime('day')); const first = runtime.render(undefined)
  vi.advanceTimersByTime(120_000)
  expect(runtime.rerender()).toBe(first)
  vi.setSystemTime(new Date('2026-11-19T10:00:30Z'))
  const listener = vi.mocked(window.addEventListener).mock.calls.find(call => call[0] === 'focus')?.[1]
  expect(typeof listener).toBe('function')
  if (typeof listener === 'function') listener(new Event('focus'))
  expect(runtime.rerender().getDate()).toBe(19)
  runtime.unmount(); expect(vi.getTimerCount()).toBe(0)
})
