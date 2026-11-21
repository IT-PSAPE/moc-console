import * as React from 'react'
import type { DragEndEvent, DragStartEvent } from '@dnd-kit/core'
import { beforeEach, expect, test, vi } from 'vitest'
import type { VenueBooking } from '@moc/types/venues'
import { MocApiError } from '@moc/sdk/error'
import { HookRuntime, createMockReactModule } from '../../../../broadcast/src/features/test-hook-runtime'

const toast = vi.fn()
const cancel = vi.fn()
const reject = vi.fn()
const sync = vi.fn()
const refresh = vi.fn()
const approve = vi.fn()
let workspace = 'workspace'
const booking = { id: 'booking', workspaceId: 'workspace', updatedAt: '2026-11-18T10:00:00.123456Z' } as VenueBooking
vi.doMock('react', () => ({ ...React, ...createMockReactModule() }))
vi.doMock('@moc/ui/components/feedback/feedback-provider', () => ({ useFeedback: () => ({ toast }) }))
vi.doMock('../../../../../../apps/console/src/lib/workspace-context', () => ({ useWorkspace: () => ({ currentWorkspaceId: workspace, role: { can_update: true } }) }))
vi.doMock('../../../../../../apps/console/src/features/venues/venue-bookings-provider', () => ({ useVenueBookings: () => ({ state: { at: new Date('2026-11-18T10:00:00Z') }, actions: { syncVenueBooking: sync, refreshVenueBooking: refresh } }) }))
vi.doMock('../../../../../../apps/console/src/data/mutate-venue-bookings', () => ({ cancelVenueBooking: cancel, rejectVenueBooking: reject, approveVenueBooking: approve, restoreVenueBooking: vi.fn() }))
const { useVenueBookingCancel } = await import('../../../../../../apps/console/src/features/venues/use-venue-booking-cancel')
const { useVenueBookingDecision } = await import('../../../../../../apps/console/src/features/venues/use-venue-booking-decision')
const { useVenueBookingKanbanStatusChange } = await import('../../../../../../apps/console/src/features/venues/use-venue-booking-kanban-status-change')
beforeEach(() => { vi.resetAllMocks(); workspace = 'workspace' })

test('cancel failure retains its target and exposes a scoped inline retry error', async () => {
  cancel.mockRejectedValueOnce(new Error('Offline')).mockResolvedValueOnce(booking)
  const runtime = new HookRuntime(useVenueBookingCancel)
  runtime.render()
  runtime.rerender().actions.openCancelModal(booking)
  await runtime.rerender().actions.confirmCancel('Retained reason')
  expect(runtime.rerender().state).toMatchObject({ cancelTarget: booking, isSubmitting: false, error: { title: 'Failed to cancel booking', description: 'Offline' } })
  expect(toast).not.toHaveBeenCalled()
  await runtime.rerender().actions.confirmCancel('Retained reason')
  expect(cancel).toHaveBeenCalledTimes(2)
  expect(runtime.rerender().state.cancelTarget).toBe(null)
  runtime.unmount()
})

test('reject failure stays inline and retry closes only after successful publication', async () => {
  reject.mockRejectedValueOnce(new Error('Offline')).mockResolvedValueOnce(booking)
  const runtime = new HookRuntime(useVenueBookingDecision)
  runtime.render()
  runtime.rerender().actions.openRejectModal(booking)
  await runtime.rerender().actions.confirmReject()
  expect(runtime.rerender().state).toMatchObject({ rejectTarget: booking, error: { description: 'Offline' } })
  expect(toast).not.toHaveBeenCalled()
  await runtime.rerender().actions.confirmReject()
  expect(sync).toHaveBeenCalledExactlyOnceWith(booking)
  expect(runtime.rerender().state.rejectTarget).toBe(null)
  runtime.unmount()
})

test('an old cancellation cannot publish or clear the next workspace confirmation', async () => {
  let release: (value: VenueBooking) => void = () => undefined
  cancel.mockReturnValueOnce(new Promise(resolve => { release = resolve }))
  const runtime = new HookRuntime(useVenueBookingCancel)
  runtime.render()
  runtime.rerender().actions.openCancelModal(booking)
  const pending = runtime.rerender().actions.confirmCancel('Old reason')
  workspace = 'other'
  runtime.rerender()
  runtime.rerender().actions.openCancelModal({ ...booking, id: 'next', workspaceId: 'other' })
  runtime.rerender()
  release(booking)
  await pending
  expect(runtime.rerender().state).toMatchObject({ cancelTarget: { id: 'next' }, isSubmitting: false, error: null })
  expect(sync).not.toHaveBeenCalled()
  expect(toast).not.toHaveBeenCalled()
  runtime.unmount()
})

test('a changed booking must be refreshed and reviewed before a new cancellation confirmation', async () => {
  const changed = { ...booking, updatedAt: '2026-11-18T10:00:00.123457Z' }
  cancel.mockRejectedValueOnce(new MocApiError('Booking changed', { status: 409, code: 'stale_venue_booking' })).mockResolvedValueOnce(changed)
  refresh.mockRejectedValueOnce(new Error('Offline')).mockResolvedValueOnce(true)
  const runtime = new HookRuntime(useVenueBookingCancel)
  runtime.render().actions.openCancelModal(booking)
  await runtime.rerender().actions.confirmCancel('Reason')
  expect(cancel).toHaveBeenCalledExactlyOnceWith(booking, 'Reason')
  expect(runtime.rerender().state).toMatchObject({ needsRefresh: true, cancelTarget: booking })

  await runtime.rerender().actions.confirmCancel('Reason')
  expect(runtime.rerender().state).toMatchObject({ needsRefresh: true, error: { description: 'Offline' } })
  await runtime.rerender().actions.confirmCancel('Reason')
  expect(runtime.rerender().state.cancelTarget).toBeNull()
  expect(cancel).toHaveBeenCalledTimes(1)
  expect(refresh).toHaveBeenCalledWith(booking.id, expect.any(AbortSignal))

  runtime.rerender().actions.openCancelModal(changed)
  await runtime.rerender().actions.confirmCancel('Revised reason')
  expect(cancel).toHaveBeenLastCalledWith(changed, 'Revised reason')
  runtime.unmount()
})

test('a stale immediate approval refreshes the booking and does not retry the decision', async () => {
  approve.mockRejectedValueOnce(new MocApiError('Booking changed', { status: 409, code: 'stale_venue_booking' }))
  refresh.mockResolvedValueOnce(true)
  const runtime = new HookRuntime(useVenueBookingDecision)
  expect(await runtime.render().actions.approveBooking(booking)).toBe(false)
  expect(approve).toHaveBeenCalledExactlyOnceWith(booking)
  expect(refresh).toHaveBeenCalledExactlyOnceWith(booking.id, expect.any(AbortSignal))
  expect(sync).not.toHaveBeenCalled()
  expect(toast).toHaveBeenCalledWith(expect.objectContaining({ title: 'Latest booking details loaded' }))
  runtime.unmount()
})

test('a board approval uses the schedule version shown when dragging began', async () => {
  const original = { ...booking, status: 'auto' as const, startsAt: '2027-01-01T10:00:00Z', endsAt: '2027-01-01T11:00:00Z', occurrences: [] }
  const changed = { ...original, updatedAt: '2026-11-18T10:00:00.123457Z' }
  const start = { active: { id: booking.id, data: { current: { venueBooking: original } } } } as DragStartEvent
  const end = { active: { id: booking.id, data: { current: { venueBooking: changed } } }, over: { id: 'approved' } } as DragEndEvent
  approve.mockResolvedValueOnce({ ...original, status: 'approved' })
  const runtime = new HookRuntime(useVenueBookingKanbanStatusChange)
  runtime.render().actions.handleDragStart(start)
  await runtime.rerender().actions.handleDragEnd(end)
  expect(approve).toHaveBeenCalledExactlyOnceWith(original)
  runtime.unmount()
})
