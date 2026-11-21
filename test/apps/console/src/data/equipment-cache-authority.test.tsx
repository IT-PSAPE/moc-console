import { QueryClientProvider } from '@tanstack/react-query'
import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import type { Equipment } from '@moc/types/equipment/equipment'
import type { Booking } from '@moc/types/equipment/booking'
import { queryClient } from '../../../../../apps/console/src/lib/query-client'
import { clearCurrentWorkspaceCache, setCurrentWorkspaceIdMirror } from '../../../../../apps/console/src/data/current-workspace'
import { setWorkspaceDetailData, workspaceResourceKey } from '../../../../../apps/console/src/data/workspace-resource-cache'

let workspaceId = 'workspace-a'
vi.mock('../../../../../apps/console/src/lib/workspace-context', () => ({ useWorkspace: () => ({ currentWorkspaceId: workspaceId }) }))
const { EquipmentProvider, useEquipment } = await import('../../../../../apps/console/src/features/equipment/equipment-provider')
const oldEquipment: Equipment = { id: 'equipment', name: 'Camera', serialNumber: 'CAM', category: 'camera', status: 'available', location: 'Store', lastActiveDate: '', bookedBy: null, thumbnail: null, updatedAt: '2026-11-18T10:00:00.123456Z' }
const oldBooking: Booking = { id: 'booking', trackingCode: 'CODE', title: 'Booking', bookedBy: 'Alex', checkedOutDate: '2026-11-18', expectedReturnAt: '2026-11-19', returnedDate: null, duration: '', status: 'booked', items: [], createdAt: '2026-11-01', updatedAt: '2026-11-18T10:00:00.123456Z' }

function readEquipment(): ReturnType<typeof useEquipment> {
  let result: ReturnType<typeof useEquipment> | undefined
  function Probe() { result = useEquipment(); return null }
  renderToStaticMarkup(<QueryClientProvider client={queryClient}><MemoryRouter><EquipmentProvider><Probe /></EquipmentProvider></MemoryRouter></QueryClientProvider>)
  if (!result) throw new Error('Equipment provider did not render')
  return result
}

function detail(resource: string, id: string): unknown { return queryClient.getQueryData([...workspaceResourceKey(workspaceId, resource), 'detail', id]) }

beforeEach(() => {
  clearCurrentWorkspaceCache()
  workspaceId = 'workspace-a'
  setCurrentWorkspaceIdMirror(workspaceId)
  queryClient.setQueryData(workspaceResourceKey(workspaceId, 'equipment'), [oldEquipment])
  queryClient.setQueryData(workspaceResourceKey(workspaceId, 'bookings'), [oldBooking])
})
afterEach(clearCurrentWorkspaceCache)

test('equipment and booking late results cannot supersede newer collection versions', () => {
  const equipment = { ...oldEquipment, status: 'maintenance' as const, updatedAt: '2026-11-18T10:00:00.123457Z' }
  const booking = { ...oldBooking, status: 'archived' as const, updatedAt: '2026-11-18T10:00:00.123457Z' }
  queryClient.setQueryData(workspaceResourceKey(workspaceId, 'equipment'), [equipment])
  queryClient.setQueryData(workspaceResourceKey(workspaceId, 'bookings'), [booking])
  const { actions } = readEquipment()
  actions.syncEquipment(oldEquipment)
  actions.syncBooking(oldBooking)
  expect(readEquipment().state.equipment).toEqual([equipment])
  expect(readEquipment().state.bookings).toEqual([booking])
  expect(detail('equipment', equipment.id)).toEqual(equipment)
  expect(detail('bookings', booking.id)).toEqual(booking)
})

test('authoritative detail versions reconcile stale equipment and booking collection writes', () => {
  const equipment = { ...oldEquipment, status: 'maintenance' as const, updatedAt: '2026-11-18T12:00:00Z' }
  const booking = { ...oldBooking, status: 'archived' as const, updatedAt: '2026-11-18T12:00:00Z' }
  setWorkspaceDetailData(workspaceId, 'equipment', equipment.id, equipment)
  setWorkspaceDetailData(workspaceId, 'bookings', booking.id, booking)
  const { actions } = readEquipment()
  actions.syncEquipment(oldEquipment)
  actions.syncBooking(oldBooking)
  expect(readEquipment().state.equipment).toEqual([equipment])
  expect(readEquipment().state.bookings).toEqual([booking])
})

test.each([false, true])('saving a directly opened record respects inventory cache state (loaded: %s)', (loaded) => {
  const key = workspaceResourceKey(workspaceId, 'equipment')
  queryClient.removeQueries({ queryKey: key, exact: true })
  if (loaded) queryClient.setQueryData(key, [])
  const equipment = { ...oldEquipment, location: 'Studio', updatedAt: '2026-11-18T12:00:00Z' }
  setWorkspaceDetailData(workspaceId, 'equipment', equipment.id, oldEquipment)
  readEquipment().actions.syncEquipment(equipment)
  expect(detail('equipment', equipment.id)).toEqual(equipment)
  expect(queryClient.getQueryData(key)).toEqual(loaded ? [equipment] : undefined)
})

test('late equipment adds, syncs and booking syncs cannot restore deleted records', () => {
  const { actions } = readEquipment()
  actions.removeEquipment(oldEquipment.id)
  actions.removeBooking(oldBooking.id)
  actions.addEquipment(oldEquipment)
  actions.syncEquipment(oldEquipment)
  actions.syncBooking(oldBooking)
  expect(readEquipment().state.equipment).toEqual([])
  expect(readEquipment().state.bookings).toEqual([])
  expect(detail('equipment', oldEquipment.id)).toBeNull()
  expect(detail('bookings', oldBooking.id)).toBeNull()
})

test('same-version optimistic status changes and authoritative rollback remain allowed', () => {
  const { actions } = readEquipment()
  actions.syncEquipment({ ...oldEquipment, status: 'booked' })
  actions.syncBooking({ ...oldBooking, status: 'checked_out' })
  actions.syncEquipment(oldEquipment)
  actions.syncBooking(oldBooking)
  expect(readEquipment().state.equipment).toEqual([oldEquipment])
  expect(readEquipment().state.bookings).toEqual([oldBooking])
})

test('captured equipment and booking actions cannot populate another workspace generation', () => {
  const { actions } = readEquipment()
  clearCurrentWorkspaceCache()
  setCurrentWorkspaceIdMirror(workspaceId)
  actions.addEquipment(oldEquipment)
  actions.syncEquipment(oldEquipment)
  actions.syncBooking(oldBooking)
  actions.removeEquipment(oldEquipment.id)
  actions.removeBooking(oldBooking.id)
  expect(detail('equipment', oldEquipment.id)).toBeUndefined()
  expect(detail('bookings', oldBooking.id)).toBeUndefined()
  expect(queryClient.getQueryData(workspaceResourceKey(workspaceId, 'equipment'))).toBeUndefined()
  expect(queryClient.getQueryData(workspaceResourceKey(workspaceId, 'bookings'))).toBeUndefined()
})
