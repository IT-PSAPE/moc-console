import { expect, test } from 'vitest'
import type { ProviderCreateAttempt } from '@moc/types/streams/provider-create-attempt'
import type { CreateStreamParams } from '../../../../../apps/console/src/data/create-stream-types'
import type { CreateMeetingParams } from '../../../../../apps/console/src/data/mutate-zoom'
import { isCreationInProgress, pendingCreationDetails, youtubeCreateDraft, youtubeCreateParamsFromDraft, zoomCreateDraft, zoomCreateParamsFromDraft } from '../../../../../apps/console/src/data/provider-create-draft'
import { providerCreateFingerprint } from '../../../../../apps/console/src/data/provider-create-attempt'

const streamParams: CreateStreamParams = {
  requestId: 'request-1', title: 'Sunday service', description: 'Live', privacyStatus: 'unlisted', isForKids: false, scheduledStartTime: '2030-01-03T06:50:00.000Z', categoryId: '22',
  tags: ['church'], latencyPreference: 'low', enableDvr: true, enableEmbed: false, enableAutoStart: false, enableAutoStop: true, playlistId: null, thumbnail: null,
}
const meetingParams: CreateMeetingParams = {
  requestId: 'request-2', topic: 'Leaders sync', description: 'Weekly', startTime: '2030-01-03T06:50:00.000Z', duration: 45, timezone: 'UTC',
  recurrenceType: 'weekly', recurrenceInterval: 1, recurrenceDays: '2,4', waitingRoom: true, muteOnEntry: false, continuousChat: true,
}

function attempt(overrides: Partial<ProviderCreateAttempt> = {}): ProviderCreateAttempt {
  return { id: 'a', localId: 'l', provider: 'youtube', workspaceId: 'w', generation: 'g', fingerprint: 'f', notifyDestinations: null, stage: 'creating', operation: null, remoteIds: {}, message: null, revision: 1, draft: null, createdBy: 'u', createdByName: 'Ada Lovelace', createdAt: '2030-01-01T10:00:00.000Z', updatedAt: '2030-01-01T10:00:00.000Z', ...overrides }
}

test('the YouTube draft keeps only the form values and ignores extra caller fields', () => {
  const draft = youtubeCreateDraft({ ...streamParams, signal: new AbortController().signal, savePreset: true, createAttempt: attempt(), notifyDestinations: [] } as CreateStreamParams)
  expect(Object.keys(draft).sort()).toEqual(['categoryId', 'description', 'enableAutoStart', 'enableAutoStop', 'enableDvr', 'enableEmbed', 'isForKids', 'latencyPreference', 'playlistId', 'privacyStatus', 'requestId', 'scheduledStartTime', 'tags', 'title'])
  expect(JSON.parse(JSON.stringify(draft))).toEqual(draft)
})

test('the Zoom draft keeps only the meeting values', () => {
  const draft = zoomCreateDraft({ ...meetingParams, signal: new AbortController().signal, notifyDestinations: [] } as CreateMeetingParams)
  expect(Object.keys(draft).sort()).toEqual(['continuousChat', 'description', 'duration', 'muteOnEntry', 'recurrenceDays', 'recurrenceInterval', 'recurrenceType', 'requestId', 'startTime', 'timezone', 'topic', 'waitingRoom'])
})

test('a saved draft rebuilds the same form values after a JSON round trip', async () => {
  const saved = JSON.parse(JSON.stringify(youtubeCreateDraft(streamParams))) as Record<string, unknown>
  const rebuilt = youtubeCreateParamsFromDraft(saved)
  expect(rebuilt).not.toBeNull()
  expect(await providerCreateFingerprint(youtubeCreateDraft({ ...rebuilt!, thumbnail: null }))).toBe(await providerCreateFingerprint(youtubeCreateDraft(streamParams)))
  const zoom = zoomCreateParamsFromDraft(JSON.parse(JSON.stringify(zoomCreateDraft(meetingParams))) as Record<string, unknown>)
  expect(zoom).toEqual({ requestId: 'request-2', topic: 'Leaders sync', description: 'Weekly', startTime: '2030-01-03T06:50:00.000Z', duration: 45, timezone: 'UTC', recurrenceType: 'weekly', recurrenceInterval: 1, recurrenceDays: '2,4', waitingRoom: true, muteOnEntry: false, continuousChat: true })
})

test('nullable values survive missing keys without changing the fingerprint', async () => {
  const sparse = { ...streamParams, scheduledStartTime: undefined, categoryId: undefined, playlistId: undefined, requestId: undefined } as unknown as CreateStreamParams
  const draft = youtubeCreateDraft(sparse)
  expect(draft).toMatchObject({ scheduledStartTime: null, categoryId: null, playlistId: null })
  const rebuilt = youtubeCreateParamsFromDraft(JSON.parse(JSON.stringify(draft)) as Record<string, unknown>)
  expect(await providerCreateFingerprint(youtubeCreateDraft({ ...rebuilt!, thumbnail: null }))).toBe(await providerCreateFingerprint(draft))
})

test('the fingerprint does not depend on the thumbnail', async () => {
  const withThumbnail = { ...streamParams, thumbnail: { blob: new Blob(['image']), origin: 'file' as const, sourceUrl: null } }
  expect(await providerCreateFingerprint(youtubeCreateDraft(withThumbnail))).toBe(await providerCreateFingerprint(youtubeCreateDraft(streamParams)))
})

test('an invalid or missing draft cannot be rebuilt', () => {
  expect(youtubeCreateParamsFromDraft(null)).toBeNull()
  expect(zoomCreateParamsFromDraft(null)).toBeNull()
  expect(youtubeCreateParamsFromDraft({ ...youtubeCreateDraft(streamParams), privacyStatus: 'secret' })).toBeNull()
  expect(youtubeCreateParamsFromDraft({ ...youtubeCreateDraft(streamParams), tags: ['ok', 3] })).toBeNull()
  expect(zoomCreateParamsFromDraft({ ...zoomCreateDraft(meetingParams), duration: 'long' })).toBeNull()
  expect(zoomCreateParamsFromDraft({ ...zoomCreateDraft(meetingParams), recurrenceType: 'yearly' })).toBeNull()
})

test('pending details name the creation, its start and whether Retry can rebuild it', () => {
  expect(pendingCreationDetails(attempt({ draft: youtubeCreateDraft(streamParams) }))).toEqual({ title: 'Sunday service', startsAt: '2030-01-03T06:50:00.000Z', canRetry: true })
  expect(pendingCreationDetails(attempt({ provider: 'zoom', draft: zoomCreateDraft(meetingParams) }))).toEqual({ title: 'Leaders sync', startsAt: '2030-01-03T06:50:00.000Z', canRetry: true })
  expect(pendingCreationDetails(attempt({ draft: null }))).toEqual({ title: 'Untitled', startsAt: null, canRetry: false })
  expect(pendingCreationDetails(attempt({ draft: { ...youtubeCreateDraft(streamParams), isForKids: 'no' } }))).toMatchObject({ title: 'Sunday service', canRetry: false })
})

test('a creation is in progress only while it keeps reporting back without a failure', () => {
  const now = Date.parse('2030-01-01T10:01:00.000Z')
  expect(isCreationInProgress(attempt({ stage: 'creating' }), now)).toBe(true)
  expect(isCreationInProgress(attempt({ stage: 'persisting' }), now)).toBe(true)
  expect(isCreationInProgress(attempt({ stage: 'creating' }), now + 2 * 60_000)).toBe(false)
  expect(isCreationInProgress(attempt({ stage: 'ready', message: 'YouTube said no' }), now)).toBe(false)
  expect(isCreationInProgress(attempt({ stage: 'unconfirmed' }), now)).toBe(false)
  expect(isCreationInProgress(attempt({ stage: 'complete' }), now)).toBe(false)
  expect(isCreationInProgress(attempt({ stage: 'creating', updatedAt: null }), now)).toBe(false)
})
