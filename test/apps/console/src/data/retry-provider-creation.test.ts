import { beforeEach, expect, test, vi } from 'vitest'
import type { Stream } from '@moc/types/streams/stream'
import type { ZoomMeeting } from '@moc/types/streams/zoom'
import { fixture, fixtureMoc, providerCreates, resetProviderFixture, savedAttempt, scopedCalls, WORKSPACE_A } from './provider-workspace-fixture'

vi.doMock('../../../../../apps/console/src/lib/moc-client', () => ({ moc: fixtureMoc }))
vi.doMock('../../../../../apps/console/src/data/current-workspace', () => ({ getCurrentWorkspaceId: async () => fixture.selectedWorkspace }))
const { createStream } = await import('../../../../../apps/console/src/data/mutate-streams')
const { createZoomMeeting } = await import('../../../../../apps/console/src/data/mutate-zoom')
const { createProviderCreateAttempt, prepareProviderCreateAttempt, checkpointProviderCreateAttempt, ProviderCreateOutcomeError } = await import('../../../../../apps/console/src/data/provider-create-attempt')
const { dismissProviderCreation, fetchPendingProviderCreations, retryProviderCreation } = await import('../../../../../apps/console/src/data/retry-provider-creation')

const streamParams: Parameters<typeof createStream>[0] = {
  title: 'Sunday service', description: '', privacyStatus: 'unlisted', isForKids: false, scheduledStartTime: null,
  categoryId: '22', tags: ['test'], latencyPreference: 'normal', enableDvr: true, enableEmbed: true,
  enableAutoStart: false, enableAutoStop: true, playlistId: null, thumbnail: null,
}
const meetingParams: Parameters<typeof createZoomMeeting>[0] = {
  topic: 'Leaders sync', description: '', startTime: '2099-01-01T12:00:00.000Z', duration: 60, timezone: 'UTC',
  recurrenceType: 'none', recurrenceInterval: null, recurrenceDays: null, waitingRoom: true, muteOnEntry: true, continuousChat: false,
}
const now = () => new Date().toISOString()

function listedBroadcast(id: string, title: string, publishedAt: string): Record<string, unknown> {
  return { id, snippet: { title, publishedAt, scheduledStartTime: '2099-01-01T12:00:00Z' }, status: { privacyStatus: 'unlisted', lifeCycleStatus: 'created' } }
}
function foundBroadcast(): void {
  fixture.listedBroadcasts = [listedBroadcast('broadcast-found', 'Sunday service', now())]
  fixture.youtubeBroadcast = { ...listedBroadcast('broadcast-found', 'Sunday service', now()), contentDetails: {} }
}
async function unconfirmedBroadcast(): Promise<void> {
  fixture.youtubeRejection = { path: '/liveBroadcasts', status: 502, code: 'upstream_failed', error: 'YouTube is temporarily unavailable' }
  await expect(createStream({ ...streamParams, createAttempt: createProviderCreateAttempt() }, WORKSPACE_A)).rejects.toBeInstanceOf(ProviderCreateOutcomeError)
  fixture.youtubeRejection = null
}
async function unconfirmedMeeting(): Promise<void> {
  fixture.zoomRejection = { status: 502, code: 'upstream_failed', error: 'Zoom is temporarily unavailable' }
  await expect(createZoomMeeting({ ...meetingParams, createAttempt: createProviderCreateAttempt() }, WORKSPACE_A)).rejects.toBeInstanceOf(ProviderCreateOutcomeError)
  fixture.zoomRejection = null
}
const zoomCreates = () => providerCreates('users%2Fme%2Fmeetings')
const localInserts = (operation: string) => scopedCalls().filter(call => call.body?.operation === operation).length

beforeEach(resetProviderFixture)

test('another member can see a failed creation and retry it from its saved form values', async () => {
  await unconfirmedBroadcast()
  const [pending] = await fetchPendingProviderCreations(WORKSPACE_A)
  expect(pending).toMatchObject({ provider: 'youtube', stage: 'unconfirmed' })
  const result = await retryProviderCreation(savedAttempt('youtube')!)
  expect(result).toMatchObject({ provider: 'youtube', stream: { youtubeBroadcastId: 'broadcast-a' }, warning: null })
  expect(savedAttempt('youtube')).toMatchObject({ stage: 'reviewed' })
  expect(localInserts('insertStream')).toBe(1)
})

test('retrying a YouTube creation that is already on the channel adopts it without a second broadcast', async () => {
  await unconfirmedBroadcast()
  foundBroadcast()
  const result = await retryProviderCreation(savedAttempt('youtube')!)
  expect(result).toMatchObject({ provider: 'youtube', stream: { youtubeBroadcastId: 'broadcast-found' } })
  expect(providerCreates('/liveBroadcasts?')).toBe(1)
  expect(localInserts('insertStream')).toBe(1)
})

test('a found YouTube broadcast Console already saved resolves the creation without an insert', async () => {
  await unconfirmedBroadcast()
  foundBroadcast()
  fixture.localStreams = [{ id: 'local-stream', workspaceId: WORKSPACE_A, youtubeBroadcastId: 'broadcast-found', title: 'Sunday service' } as Stream]
  const result = await retryProviderCreation(savedAttempt('youtube')!)
  expect(result).toMatchObject({ provider: 'youtube', stream: { id: 'local-stream' } })
  expect(providerCreates('/liveBroadcasts?')).toBe(1)
  expect(providerCreates('/liveStreams?')).toBe(0)
  expect(localInserts('insertStream')).toBe(0)
  expect(savedAttempt('youtube')?.stage).toBe('reviewed')
})

test('a broadcast with another title or a time outside the attempt is not adopted', async () => {
  await unconfirmedBroadcast()
  fixture.listedBroadcasts = [listedBroadcast('other-title', 'Other service', now()), listedBroadcast('too-old', 'Sunday service', new Date(Date.now() - 60 * 60_000).toISOString())]
  await retryProviderCreation(savedAttempt('youtube')!)
  expect(providerCreates('/liveBroadcasts?')).toBe(2)
})

test('when the provider has nothing, retrying an unconfirmed YouTube creation creates it', async () => {
  await unconfirmedBroadcast()
  const result = await retryProviderCreation(savedAttempt('youtube')!)
  expect(result.provider).toBe('youtube')
  expect(providerCreates('/liveBroadcasts?')).toBe(2)
  expect(localInserts('insertStream')).toBe(1)
})

test('a failed lookup creates nothing and keeps the creation unconfirmed', async () => {
  await unconfirmedBroadcast()
  fixture.failProviderList = true
  await expect(retryProviderCreation(savedAttempt('youtube')!)).rejects.toThrow('Provider list unavailable')
  expect(providerCreates('/liveBroadcasts?')).toBe(1)
  expect(savedAttempt('youtube')?.stage).toBe('unconfirmed')
})

test('retrying an unconfirmed Zoom creation that exists on Zoom adopts it without a second meeting', async () => {
  await unconfirmedMeeting()
  fixture.listedMeetings = [{ id: 101, topic: 'Leaders sync', created_at: now() }]
  const result = await retryProviderCreation(savedAttempt('zoom')!)
  expect(result).toMatchObject({ provider: 'zoom', meeting: { zoomMeetingId: 101 } })
  expect(zoomCreates()).toBe(1)
  expect(localInserts('insertZoomMeeting')).toBe(1)
})

test('a found Zoom meeting Console already saved resolves the creation without an insert', async () => {
  await unconfirmedMeeting()
  fixture.listedMeetings = [{ id: 101, topic: 'Leaders sync', created_at: now() }]
  fixture.localMeetings = [{ id: 'local-meeting', workspaceId: WORKSPACE_A, zoomMeetingId: 101, topic: 'Leaders sync' } as ZoomMeeting]
  const result = await retryProviderCreation(savedAttempt('zoom')!)
  expect(result).toMatchObject({ provider: 'zoom', meeting: { id: 'local-meeting' } })
  expect(zoomCreates()).toBe(1)
  expect(localInserts('insertZoomMeeting')).toBe(0)
  expect(savedAttempt('zoom')?.stage).toBe('reviewed')
})

test('when Zoom has nothing, retrying creates the meeting; a failed lookup creates nothing', async () => {
  await unconfirmedMeeting()
  fixture.failProviderList = true
  await expect(retryProviderCreation(savedAttempt('zoom')!)).rejects.toThrow('Provider list unavailable')
  expect(zoomCreates()).toBe(1)
  expect(savedAttempt('zoom')?.stage).toBe('unconfirmed')
  fixture.failProviderList = false
  const result = await retryProviderCreation(savedAttempt('zoom')!)
  expect(result.provider).toBe('zoom')
  expect(zoomCreates()).toBe(2)
})

test('a Zoom refusal keeps the creation saved and ready with the reason, without acknowledging it', async () => {
  fixture.zoomRejection = { status: 403, code: 'forbidden', error: 'Zoom refused this meeting' }
  await expect(createZoomMeeting({ ...meetingParams, createAttempt: createProviderCreateAttempt() }, WORKSPACE_A)).rejects.toMatchObject({ code: 'forbidden' })
  expect(savedAttempt('zoom')).toMatchObject({ stage: 'ready', remoteIds: {}, message: 'Zoom refused this meeting', draft: { topic: 'Leaders sync' } })
  expect(scopedCalls().some(call => call.body?.operation === 'acknowledgeProviderCreateAttempt')).toBe(false)
  fixture.zoomRejection = null
  const result = await retryProviderCreation(savedAttempt('zoom')!)
  expect(result.provider).toBe('zoom')
})

test('retry without readable saved details fails before touching the provider', async () => {
  await unconfirmedBroadcast()
  const attempt = { ...savedAttempt('youtube')!, draft: null }
  await expect(retryProviderCreation(attempt)).rejects.toThrow('This creation has no saved details to retry.')
  expect(providerCreates('/liveBroadcasts?')).toBe(1)
})

test('retry leaves the list copy of the creation untouched', async () => {
  await unconfirmedBroadcast()
  const listed = { ...savedAttempt('youtube')! }
  await retryProviderCreation(listed)
  expect(listed).toMatchObject({ stage: 'unconfirmed', remoteIds: {} })
})

test('a creation another request is running right now is not started twice', async () => {
  await unconfirmedBroadcast()
  const saved = savedAttempt('youtube')!
  Object.assign(saved, { stage: 'creating', message: null })
  await expect(retryProviderCreation({ ...saved })).rejects.toThrow('already in progress')
  expect(providerCreates('/liveBroadcasts?')).toBe(1)
})

test('dismissing closes a saved creation', async () => {
  await unconfirmedBroadcast()
  await dismissProviderCreation(savedAttempt('youtube')!)
  expect(savedAttempt('youtube')?.stage).toBe('reviewed')
})

test('an edited form after a failure starts a new creation and drops only an earlier one the provider never saw', async () => {
  const drafts = (title: string) => ({ title })
  const never = createProviderCreateAttempt()
  await prepareProviderCreateAttempt(never, 'youtube', WORKSPACE_A, 'youtube-generation', 'first', [], drafts('first'))
  const neverId = never.id
  await prepareProviderCreateAttempt(never, 'youtube', WORKSPACE_A, 'youtube-generation', 'second', [], drafts('second'))
  expect(never.id).not.toBe(neverId)
  expect(fixture.attempts.get(neverId)?.stage).toBe('reviewed')
  expect(fixture.attempts.get(never.id)).toMatchObject({ stage: 'ready', fingerprint: 'second', draft: { title: 'second' } })

  const known = createProviderCreateAttempt()
  await prepareProviderCreateAttempt(known, 'youtube', WORKSPACE_A, 'youtube-generation', 'known', [], drafts('known'))
  const knownId = known.id
  await checkpointProviderCreateAttempt(known, { stage: 'creating', operation: 'broadcastId' })
  await checkpointProviderCreateAttempt(known, { stage: 'remote', operation: null, remoteIds: { broadcastId: 'kept' } })
  await prepareProviderCreateAttempt(known, 'youtube', WORKSPACE_A, 'youtube-generation', 'edited', [], drafts('edited'))
  expect(known.id).not.toBe(knownId)
  expect(known.remoteIds).toEqual({})
  expect(fixture.attempts.get(knownId)).toMatchObject({ stage: 'remote', remoteIds: { broadcastId: 'kept' } })

  const unconfirmed = createProviderCreateAttempt()
  await prepareProviderCreateAttempt(unconfirmed, 'youtube', WORKSPACE_A, 'youtube-generation', 'sent', [], drafts('sent'))
  const unconfirmedId = unconfirmed.id
  await checkpointProviderCreateAttempt(unconfirmed, { stage: 'creating', operation: 'broadcastId' })
  await checkpointProviderCreateAttempt(unconfirmed, { stage: 'unconfirmed', message: 'YouTube did not respond' })
  await prepareProviderCreateAttempt(unconfirmed, 'youtube', WORKSPACE_A, 'youtube-generation', 'changed', [], drafts('changed'))
  expect(fixture.attempts.get(unconfirmedId)?.stage).toBe('unconfirmed')
})

test('a form left open after a teammate finished its creation returns that stream instead of creating another', async () => {
  const formAttempt = createProviderCreateAttempt()
  fixture.youtubeRejection = { path: '/liveBroadcasts', status: 502, code: 'upstream_failed', error: 'YouTube is temporarily unavailable' }
  await expect(createStream({ ...streamParams, createAttempt: formAttempt }, WORKSPACE_A)).rejects.toBeInstanceOf(ProviderCreateOutcomeError)
  fixture.youtubeRejection = null
  await retryProviderCreation(savedAttempt('youtube')!)
  fixture.confirmedInsert = true
  const sentId = formAttempt.localId
  const result = await createStream({ ...streamParams, createAttempt: formAttempt }, WORKSPACE_A)
  expect(result.stream.id).toBe(sentId)
  expect(providerCreates('/liveBroadcasts?')).toBe(2)
  expect(localInserts('insertStream')).toBe(1)
})

test('a Zoom form left open after a teammate finished its creation returns that meeting instead of creating another', async () => {
  const formAttempt = createProviderCreateAttempt()
  fixture.zoomRejection = { status: 502, code: 'upstream_failed', error: 'Zoom is temporarily unavailable' }
  await expect(createZoomMeeting({ ...meetingParams, createAttempt: formAttempt }, WORKSPACE_A)).rejects.toBeInstanceOf(ProviderCreateOutcomeError)
  fixture.zoomRejection = null
  await retryProviderCreation(savedAttempt('zoom')!)
  fixture.confirmedInsert = true
  const sentId = formAttempt.localId
  const meeting = await createZoomMeeting({ ...meetingParams, createAttempt: formAttempt }, WORKSPACE_A)
  expect(meeting.id).toBe(sentId)
  expect(zoomCreates()).toBe(2)
  expect(localInserts('insertZoomMeeting')).toBe(1)
})

test('a broadcast sync already saved under its own record closes the creation instead of failing every retry', async () => {
  await unconfirmedBroadcast()
  const saved = savedAttempt('youtube')!
  Object.assign(saved, { stage: 'remote', remoteIds: { broadcastId: 'broadcast-a' }, revision: saved.revision + 1 })
  fixture.localStreams = [{ id: 'synced-stream', workspaceId: WORKSPACE_A, youtubeBroadcastId: 'broadcast-a', title: 'Sunday service' } as Stream]
  const result = await retryProviderCreation(saved)
  expect(result).toMatchObject({ provider: 'youtube', stream: { id: 'synced-stream' } })
  expect(localInserts('insertStream')).toBe(0)
  expect(savedAttempt('youtube')?.stage).toBe('reviewed')
})

test('a meeting sync already saved under its own record closes the creation instead of failing every retry', async () => {
  await unconfirmedMeeting()
  const saved = savedAttempt('zoom')!
  Object.assign(saved, { stage: 'remote', remoteIds: { meetingId: '101' }, revision: saved.revision + 1 })
  fixture.localMeetings = [{ id: 'synced-meeting', workspaceId: WORKSPACE_A, zoomMeetingId: 101, topic: 'Leaders sync' } as ZoomMeeting]
  const result = await retryProviderCreation(saved)
  expect(result).toMatchObject({ provider: 'zoom', meeting: { id: 'synced-meeting' } })
  expect(localInserts('insertZoomMeeting')).toBe(0)
  expect(savedAttempt('zoom')?.stage).toBe('reviewed')
})

test('a retry from a stale list does not bring back a broadcast an earlier refusal already removed', async () => {
  await unconfirmedBroadcast()
  const stale = { ...savedAttempt('youtube')!, stage: 'remote' as const, remoteIds: { broadcastId: 'deleted-broadcast' } }
  Object.assign(savedAttempt('youtube')!, { stage: 'ready', remoteIds: {}, message: 'YouTube refused the stream.' })
  const result = await retryProviderCreation(stale)
  expect(result).toMatchObject({ provider: 'youtube', stream: { youtubeBroadcastId: 'broadcast-a' } })
  expect(scopedCalls().some(call => call.path.includes('deleted-broadcast'))).toBe(false)
})
