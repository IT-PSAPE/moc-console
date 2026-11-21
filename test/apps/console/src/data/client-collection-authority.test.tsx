import { QueryClientProvider } from '@tanstack/react-query'
import { createElement, type ReactNode } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import type { VenueBooking } from '@moc/types/venues'
import type { Stream, YouTubeConnection } from '@moc/types/streams/stream'
import type { ZoomMeeting, ZoomConnection } from '@moc/types/streams/zoom'
import type { Broadcast } from '@moc/types/broadcast/broadcast'
import type { DailyQuote } from '@moc/sdk/daily-quotes'
import { deferred } from '../../../../helpers/async'
import { queryClient } from '../../../../../apps/console/src/lib/query-client'
import { clearCurrentWorkspaceCache, setCurrentWorkspaceIdMirror } from '../../../../../apps/console/src/data/current-workspace'
import { workspaceResourceKey } from '../../../../../apps/console/src/data/workspace-resource-cache'

let workspaceId = 'workspace-a'
const updateBroadcast = vi.fn<(...args: unknown[]) => Promise<Broadcast>>()
const createBroadcast = vi.fn<(...args: unknown[]) => Promise<Broadcast>>()
const activateQuote = vi.fn<(...args: unknown[]) => Promise<DailyQuote>>()
vi.mock('../../../../../apps/console/src/lib/workspace-context', () => ({ useWorkspace: () => ({ currentWorkspaceId: workspaceId, role: { can_manage_roles: true } }) }))
vi.mock('@moc/ui/components/feedback/feedback-provider', () => ({ useFeedback: () => ({ toast: vi.fn() }) }))
vi.mock('../../../../../apps/console/src/data/mutate-broadcasts', () => ({ updateBroadcast: (...args: unknown[]) => updateBroadcast(...args), createBroadcast: (...args: unknown[]) => createBroadcast(...args), deleteBroadcast: vi.fn() }))
vi.mock('../../../../../apps/console/src/features/daily-quotes/daily-quote-service', () => ({ changeDailyQuoteActive: (...args: unknown[]) => activateQuote(...args), fetchDailyQuotes: async () => [], fetchDailyQuote: async () => null, saveDailyQuote: vi.fn(), setTodayDailyQuote: vi.fn(), uploadDailyQuoteImage: vi.fn() }))
const { StreamsProvider, useStreams } = await import('../../../../../apps/console/src/features/streams/streams-provider')
const { VenueBookingsProvider, useVenueBookings } = await import('../../../../../apps/console/src/features/venues/venue-bookings-provider')
const { BroadcastsProvider, useBroadcasts } = await import('../../../../../apps/console/src/features/broadcasts/broadcasts-provider')
const { useDailyQuotes } = await import('../../../../../apps/console/src/features/daily-quotes/use-daily-quotes')
const { useProviderFailure } = await import('../../../../../apps/console/src/features/streams/use-provider-failure')
const { ProviderRequestError } = await import('../../../../../apps/console/src/lib/provider-request-error')

function read<T>(hook: () => T, Provider?: (props: { children: ReactNode }) => ReactNode): T {
  let result: T | undefined
  function Probe() { result = hook(); return null }
  const child = Provider ? createElement(Provider, null, createElement(Probe)) : createElement(Probe)
  renderToStaticMarkup(createElement(QueryClientProvider, { client: queryClient }, createElement(MemoryRouter, null, child)))
  if (result === undefined) throw new Error('Hook did not render')
  return result
}
function seed<T>(resource: string, items: T[]): void { queryClient.setQueryData(workspaceResourceKey(workspaceId, resource), items) }
const oldRow = { id: 'row', title: 'Earlier', updatedAt: '2026-11-18 12:00:00.123456+02' }
const newerRow = { ...oldRow, title: 'Newer', updatedAt: '2026-11-18 12:00:00.123999+02' }
beforeEach(() => { clearCurrentWorkspaceCache(); workspaceId = 'workspace-a'; setCurrentWorkspaceIdMirror(workspaceId); vi.clearAllMocks() })
afterEach(clearCurrentWorkspaceCache)

test('Venue approval cannot replace a newer cancellation in either list or detail', () => {
  const approved = { ...oldRow, status: 'approved' } as VenueBooking
  const cancelled = { ...newerRow, status: 'cancelled' } as VenueBooking
  seed('venue-bookings', [approved])
  const { actions } = read(useVenueBookings, VenueBookingsProvider)
  actions.syncVenueBooking(cancelled)
  actions.syncVenueBooking(approved)
  expect(read(useVenueBookings, VenueBookingsProvider).state.bookings).toEqual([cancelled])
  expect(queryClient.getQueryData([...workspaceResourceKey(workspaceId, 'venue-bookings'), 'detail', oldRow.id])).toEqual(cancelled)
})

test.each(['streams', 'zoom-meetings'] as const)('%s late row and bulk publication respect a confirmed deletion', resource => {
  const row = { ...oldRow, workspaceId } as Stream & ZoomMeeting
  seed(resource, [row])
  const { actions } = read(useStreams, StreamsProvider)
  if (resource === 'streams') { actions.removeStream(row.id); actions.syncStream(row); actions.setStreams([row]) }
  else { actions.removeMeeting(row.id); actions.syncMeeting(row); actions.setZoomMeetings([row]) }
  const state = read(useStreams, StreamsProvider).state
  expect(resource === 'streams' ? state.streams : state.zoomMeetings).toEqual([])
  expect(queryClient.getQueryData([...workspaceResourceKey(workspaceId, resource), 'detail', row.id])).toBeNull()
})

test.each(['streams', 'zoom-meetings'] as const)('%s bulk snapshots preserve newer rows and IDs created after the snapshot began', resource => {
  const row = { ...oldRow, workspaceId } as Stream & ZoomMeeting
  const latest = { ...newerRow, workspaceId } as Stream & ZoomMeeting
  const added = { ...latest, id: 'created-after-sync-start' }
  seed(resource, [row])
  const { actions } = read(useStreams, StreamsProvider)
  if (resource === 'streams') { actions.syncStream(latest); actions.syncStream(added); actions.setStreams([row]) }
  else { actions.syncMeeting(latest); actions.syncMeeting(added); actions.setZoomMeetings([row]) }
  const state = read(useStreams, StreamsProvider).state
  const rows = resource === 'streams' ? state.streams : state.zoomMeetings
  expect(rows).toContainEqual(latest)
  expect(rows).toContainEqual(added)
})

test('a Broadcast late acknowledgement preserves and returns the newer cached canonical row', async () => {
  const row = { ...oldRow, workspaceId, items: [] } as unknown as Broadcast
  const latest = { ...row, ...newerRow }
  seed('broadcasts', [row])
  const held = deferred<Broadcast>()
  updateBroadcast.mockReturnValueOnce(held.promise)
  const changing = read(useBroadcasts, BroadcastsProvider).actions.updateBroadcast({ id: row.id } as never)
  seed('broadcasts', [latest])
  held.resolve(row)
  await expect(changing).resolves.toEqual(latest)
  expect(read(useBroadcasts, BroadcastsProvider).state.broadcasts).toEqual([latest])
})

test.each(['streams', 'zoom-meetings'] as const)('%s an older bulk snapshot cannot undo a later canonical absence', resource => {
  const row = { ...oldRow, workspaceId } as Stream & ZoomMeeting
  seed(resource, [row])
  const { actions } = read(useStreams, StreamsProvider)
  if (resource === 'streams') { actions.setStreams([]); actions.setStreams([row]) }
  else { actions.setZoomMeetings([]); actions.setZoomMeetings([row]) }
  const state = read(useStreams, StreamsProvider).state
  expect(resource === 'streams' ? state.streams : state.zoomMeetings).toEqual([])
})

test('an idempotent Broadcast create acknowledgement cannot duplicate the same ID', async () => {
  const row = { ...oldRow, workspaceId, items: [] } as unknown as Broadcast
  seed('broadcasts', [row])
  createBroadcast.mockResolvedValueOnce(row)
  await read(useBroadcasts, BroadcastsProvider).actions.createBroadcast({} as never)
  expect(read(useBroadcasts, BroadcastsProvider).state.broadcasts).toEqual([row])
})

test('a quote activation acknowledgement cannot replace a newer observed text version', async () => {
  const quote = { ...oldRow, text: 'Earlier text', active: true, attribution: null, imageUrl: null, createdAt: oldRow.updatedAt } as DailyQuote
  const latest = { ...quote, ...newerRow, active: false, text: 'Newer text' }
  seed('daily-quotes', [quote])
  const held = deferred<DailyQuote>()
  activateQuote.mockReturnValueOnce(held.promise)
  const changing = read(useDailyQuotes).actions.changeActiveFor(quote)(false)
  seed('daily-quotes', [latest])
  held.resolve({ ...quote, active: false })
  await changing
  expect(read(useDailyQuotes).state.visibleQuotes).toEqual([latest])
})

test.each(['youtube', 'zoom'] as const)('a late %s failure cannot restore a disconnected or replaced connection', provider => {
  const connection = { id: 'connection', workspaceId, status: 'active', generation: 'old-epoch' } as YouTubeConnection & ZoomConnection
  const resource = provider === 'youtube' ? 'youtube-connection' : 'zoom-connection'
  queryClient.setQueryData(workspaceResourceKey(workspaceId, resource), connection)
  const { actions } = read(useStreams, StreamsProvider)
  const setter = provider === 'youtube' ? actions.setYouTubeConnection : actions.setZoomConnection
  const failure = read(() => useProviderFailure(connection, setter))
  setter(null)
  failure.actions.record(new ProviderRequestError('Reconnect required', 'reauth_required', 401))
  expect(queryClient.getQueryData(workspaceResourceKey(workspaceId, resource))).toBeNull()
  const replacement = { ...connection, generation: 'new-epoch' }
  setter(replacement)
  failure.actions.record(new ProviderRequestError('Late old failure', 'reauth_required', 401))
  expect(queryClient.getQueryData(workspaceResourceKey(workspaceId, resource))).toEqual(replacement)
})
