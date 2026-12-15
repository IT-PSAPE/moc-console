import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import type { Stream } from '@moc/types/streams/stream'
import type { ZoomMeeting } from '@moc/types/streams/zoom'
import { ProviderRequestError } from '../../../../../apps/console/src/lib/provider-request-error'
import { fixture, fixtureMoc, holdNextProviderRequest, resetProviderFixture, savedAttempt, scopedCalls, WORKSPACE_A, WORKSPACE_B } from './provider-workspace-fixture'

vi.doMock('../../../../../apps/console/src/lib/moc-client', () => ({ moc: fixtureMoc }))
vi.doMock('../../../../../apps/console/src/data/current-workspace', () => ({ getCurrentWorkspaceId: async () => fixture.selectedWorkspace }))
const { createStream, updateStream, deleteStream } = await import('../../../../../apps/console/src/data/mutate-streams')
const { createZoomMeeting, updateZoomMeeting, deleteZoomMeeting, deleteLocalZoomMeetingRecord } = await import('../../../../../apps/console/src/data/mutate-zoom')
const { fetchCategories, fetchPlaylists } = await import('../../../../../apps/console/src/data/fetch-streams')
const { uploadThumbnail } = await import('../../../../../apps/console/src/lib/youtube-api')
const { queueZoomMeetingOperation } = await import('../../../../../apps/console/src/data/zoom-meeting-operation-queue')
const { createProviderCreateAttempt } = await import('../../../../../apps/console/src/data/provider-create-attempt')

const streamParams: Parameters<typeof createStream>[0] = {
  title: 'Workspace A', description: '', privacyStatus: 'unlisted', isForKids: false, scheduledStartTime: null,
  categoryId: '22', tags: ['test'], latencyPreference: 'normal', enableDvr: true, enableEmbed: true,
  enableAutoStart: false, enableAutoStop: true, playlistId: 'playlist-a', thumbnail: null,
}
const meetingParams: Parameters<typeof createZoomMeeting>[0] = {
  topic: 'Workspace A', description: '', startTime: '2099-01-01T12:00:00.000Z', duration: 60, timezone: 'UTC',
  recurrenceType: 'none', recurrenceInterval: null, recurrenceDays: null, waitingRoom: true, muteOnEntry: true, continuousChat: false,
}
const stream = { ...streamParams, id: 'stream-a', workspaceId: WORKSPACE_A, youtubeBroadcastId: 'broadcast-a', thumbnailUrl: null } as Stream
const meeting = { ...meetingParams, id: 'meeting-a', workspaceId: WORKSPACE_A, zoomMeetingId: 101 } as ZoomMeeting

beforeEach(resetProviderFixture)
afterEach(() => vi.unstubAllGlobals())

test.each([null, '2030-01-03T06:50:00.000Z'])('sends a future broadcast start and preserves an explicit schedule (%s)', async (scheduledStartTime) => {
  const before = Date.now()
  await createStream({ ...streamParams, scheduledStartTime }, WORKSPACE_A)
  const call = fixture.calls.find(request => request.method === 'POST' && request.path.startsWith('/api/youtube/v3/liveBroadcasts?'))
  const snippet = call?.body?.snippet as { scheduledStartTime: string }
  if (scheduledStartTime) expect(snippet.scheduledStartTime).toBe(scheduledStartTime)
  else expect(Date.parse(snippet.scheduledStartTime)).toBeGreaterThan(before + 1_000)
})

test.each(['/liveBroadcasts', '/liveStreams'] as const)('a rejected quota request at %s stays saved and resumes without recreating a known broadcast', async path => {
  fixture.youtubeRejection = { path, status: 429, code: 'rate_limited', error: 'Wait and try again.' }
  const attempt = createProviderCreateAttempt()
  await expect(createStream({ ...streamParams, createAttempt: attempt }, WORKSPACE_A)).rejects.toMatchObject({ status: 429, code: 'rate_limited' })
  expect(savedAttempt('youtube')).toMatchObject({ stage: path === '/liveBroadcasts' ? 'ready' : 'remote', message: 'Wait and try again.', draft: { title: 'Workspace A' } })
  if (path === '/liveStreams') expect(savedAttempt('youtube')?.remoteIds).toEqual({ broadcastId: 'broadcast-a' })
  fixture.youtubeRejection = null
  const { stream } = await createStream({ ...streamParams, createAttempt: attempt }, WORKSPACE_A)
  expect(stream.streamUrl).toBe('https://www.youtube.com/watch?v=broadcast-a')
  expect(scopedCalls().filter(call => call.method === 'POST' && call.path.includes('/liveBroadcasts?'))).toHaveLength(path === '/liveBroadcasts' ? 2 : 1)
  expect(scopedCalls().some(call => call.method === 'DELETE')).toBe(false)
})

test.each([
  { path: '/liveBroadcasts', status: 502, code: 'upstream_failed', error: 'YouTube is temporarily unavailable' },
  { path: '/liveStreams', status: 502, code: 'upstream_failed', error: 'YouTube is temporarily unavailable' },
  { path: '/liveBroadcasts', status: 429, error: 'Unknown gateway response' },
] as const)('an uncertain $path response ($status) saves the creation as unconfirmed and never deletes anything', async rejection => {
  fixture.youtubeRejection = rejection
  const known = rejection.path === '/liveStreams'
  const attempt = createProviderCreateAttempt()
  await expect(createStream({ ...streamParams, createAttempt: attempt }, WORKSPACE_A)).rejects.toMatchObject({
    name: 'ProviderCreateOutcomeError',
    message: known ? "YouTube didn't confirm the stream setup. Retry to finish it." : "YouTube didn't respond. Retry checks YouTube before creating it again.",
    attempt: { stage: 'unconfirmed', operation: known ? 'streamId' : 'broadcastId' },
  })
  expect(savedAttempt('youtube')).toMatchObject({ stage: 'unconfirmed', draft: { title: 'Workspace A' } })
  expect(scopedCalls().some(call => call.method === 'DELETE')).toBe(false)
})

test('a definitive rejection after a broadcast exists removes it and keeps the creation saved and ready', async () => {
  fixture.youtubeRejection = { path: '/liveStreams', status: 403, code: 'forbidden', error: 'YouTube refused the stream setup' }
  await expect(createStream(streamParams, WORKSPACE_A)).rejects.toMatchObject({ status: 403, code: 'forbidden' })
  expect(savedAttempt('youtube')).toMatchObject({ stage: 'ready', remoteIds: {}, message: 'YouTube refused the stream setup' })
  expect(scopedCalls().filter(call => call.method === 'DELETE')).toHaveLength(1)
  expect(scopedCalls().some(call => call.body?.operation === 'acknowledgeProviderCreateAttempt')).toBe(false)
})

test('typed provider failures survive a failed cleanup so the consumer can require reconnection', async () => {
  fixture.youtubeRejection = { path: '/liveStreams', status: 401, code: 'reauth_required', error: 'Reconnect YouTube' }
  fixture.failYouTubeCleanup = true
  const failure = await createStream(streamParams, WORKSPACE_A).catch((error: unknown) => error)
  expect(failure).toBeInstanceOf(ProviderRequestError)
  expect(failure).toMatchObject({ code: 'reauth_required', status: 401, needsConnection: true })
  expect(savedAttempt('youtube')).toMatchObject({ stage: 'remote', remoteIds: { broadcastId: 'broadcast-a' }, message: 'Reconnect YouTube' })
})

test('a newly recurring Zoom meeting explicitly requests no recurrence end', async () => {
  await createZoomMeeting({ ...meetingParams, recurrenceType: 'weekly', recurrenceInterval: 2, recurrenceDays: '2,4' }, WORKSPACE_A)
  const call = scopedCalls().find((entry) => entry.method === 'POST' && entry.path.includes('users%2Fme%2Fmeetings'))
  expect(call?.body?.recurrence).toEqual({ type: 2, repeat_interval: 2, weekly_days: '2,4', end_times: 0 })
})

test.each([
  { provider: 'youtube', entity: 'stream', create: async () => (await createStream(streamParams, WORKSPACE_A)).stream },
  { provider: 'zoom', entity: 'meeting', create: () => createZoomMeeting(meetingParams, WORKSPACE_A) },
])('$provider confirms the saved record while notification delivery is still pending', async ({ provider, entity, create }) => {
  const notification = Promise.withResolvers<void>()
  fixture.notificationGate = notification.promise
  let saved: Stream | ZoomMeeting | undefined
  const creating = create().then(record => { saved = record })
  try {
    await vi.waitFor(() => {
      expect(fixture.calls.some(call => call.path.endsWith(`/${entity}-created`))).toBe(true)
    })
    expect(fixture.insertedId).toBeTruthy()
    expect(savedAttempt(provider as 'youtube' | 'zoom')?.stage).toBe('complete')
    await vi.waitFor(() => expect(saved?.id).toBe(fixture.insertedId), { timeout: 500 })
  } finally {
    notification.resolve()
    await creating
  }
})

test('YouTube create pins provider helpers, local persistence and confirmation reads across a workspace switch', async () => {
  const release = holdNextProviderRequest()
  const creating = createStream(streamParams)
  await vi.waitFor(() => expect(scopedCalls().some(call => /youtube|zoom/.test(call.path) && call.method === 'POST')).toBe(true))
  fixture.selectedWorkspace = WORKSPACE_B
  release()
  const result = await creating
  expect(result.stream.workspaceId).toBe(WORKSPACE_A)
  expect(scopedCalls().every(call => call.workspaceId === WORKSPACE_A)).toBe(true)
  expect(scopedCalls().some(call => call.path.includes('/videos') && call.method === 'PUT')).toBe(true)
  expect(scopedCalls().some(call => call.path.includes('/playlistItems'))).toBe(true)
  const notification = fixture.calls.find(call => call.path.includes('/stream-created'))
  expect(notification?.body?.streamId).toBe(result.stream.id)
})

test('YouTube keeps known resources in their originating workspace after an ambiguous local insertion failure', async () => {
  const release = holdNextProviderRequest()
  fixture.failInsert = true
  const creating = createStream(streamParams)
  const rejected = expect(creating).rejects.toThrow('the save did not finish')
  await vi.waitFor(() => expect(scopedCalls().some(call => /youtube|zoom/.test(call.path) && call.method === 'POST')).toBe(true))
  fixture.selectedWorkspace = WORKSPACE_B
  release()
  await rejected
  expect(scopedCalls().filter(call => call.method === 'DELETE')).toHaveLength(0)
  expect(scopedCalls().every(call => call.workspaceId === WORKSPACE_A)).toBe(true)
})

test('a lost insert acknowledgement confirms the committed row in the original workspace before cleanup', async () => {
  fixture.failInsert = true
  fixture.confirmedInsert = true
  const result = await createStream(streamParams, WORKSPACE_A)
  expect(result.stream.id).toBe(fixture.insertedId)
  expect(scopedCalls().some(call => call.method === 'DELETE')).toBe(false)
  expect(scopedCalls().every(call => call.workspaceId === WORKSPACE_A)).toBe(true)
})

test('Zoom keeps known resources in the selected workspace after an ambiguous local save', async () => {
  fixture.failInsert = true
  const release = holdNextProviderRequest()
  const creating = createZoomMeeting(meetingParams)
  const rejected = expect(creating).rejects.toThrow('the save did not finish')
  await vi.waitFor(() => expect(scopedCalls().some(call => call.method === 'POST' && call.path.includes('users%2Fme%2Fmeetings'))).toBe(true))
  fixture.selectedWorkspace = WORKSPACE_B
  release()
  await rejected
  expect(scopedCalls().filter(call => call.method === 'DELETE')).toHaveLength(0)
  expect(scopedCalls().every(call => call.workspaceId === WORKSPACE_A)).toBe(true)
})

test('editing and deleting existing provider records uses the records workspace rather than the current selection', async () => {
  fixture.selectedWorkspace = WORKSPACE_B
  fixture.currentStream = stream
  fixture.currentMeeting = meeting
  await updateStream(stream, { title: 'Updated title' })
  await deleteStream(stream)
  await updateZoomMeeting(meeting, { topic: 'Updated topic' })
  await deleteZoomMeeting(meeting)
  expect(scopedCalls().length).toBeGreaterThan(6)
  expect(scopedCalls().every(call => call.workspaceId === WORKSPACE_A)).toBe(true)
})

test('YouTube local-update recovery retries only changed fields in the edited record workspace', async () => {
  fixture.selectedWorkspace = WORKSPACE_B
  fixture.currentStream = stream
  fixture.failNextStreamUpdate = true
  const result = await updateStream(stream, { title: 'Updated title' })
  expect(result.reconciliationWarning).toBeNull()
  expect(scopedCalls().filter(call => call.body?.operation === 'updateStream')).toHaveLength(2)
  expect(scopedCalls().filter(call => call.body?.operation === 'updateStream').every(call => (call.body?.input as { record: unknown }).record && Object.keys((call.body?.input as { record: object }).record).join() === 'title')).toBe(true)
  expect(scopedCalls().every(call => call.workspaceId === WORKSPACE_A)).toBe(true)
})

test('stream option loaders use workspace context without treating its ID as a region code', async () => {
  fixture.selectedWorkspace = WORKSPACE_B
  await fetchCategories(WORKSPACE_A)
  await fetchPlaylists(WORKSPACE_A)
  expect(scopedCalls().every(call => call.workspaceId === WORKSPACE_A)).toBe(true)
  expect(scopedCalls()[0].path).toContain('regionCode=US')
  expect(scopedCalls()[0].path).not.toContain(`regionCode=${WORKSPACE_A}`)
})

test('a queued local Zoom deletion does not re-resolve the workspace when its turn starts', async () => {
  let release: () => void = () => undefined
  const gate = new Promise<void>((resolve) => { release = resolve })
  const previous = queueZoomMeetingOperation(WORKSPACE_A, () => gate)
  const deletion = deleteLocalZoomMeetingRecord('meeting-a')
  await Promise.resolve()
  fixture.selectedWorkspace = WORKSPACE_B
  release()
  await Promise.all([previous, deletion])
  const call = scopedCalls().find(entry => entry.body?.operation === 'deleteZoomMeeting')
  expect(call?.workspaceId).toBe(WORKSPACE_A)
})


test('thumbnail upload retains its explicit workspace while image encoding is pending', async () => {
  let finishEncoding: () => void = () => undefined
  class Reader {
    result = 'data:image/png;base64,aW1hZ2U='
    onload: (() => void) | null = null
    onerror: (() => void) | null = null
    readAsDataURL(): void { finishEncoding = () => this.onload?.() }
  }
  vi.stubGlobal('FileReader', Reader)
  const uploading = uploadThumbnail('broadcast-a', new Blob(['image'], { type: 'image/png' }), WORKSPACE_A)
  fixture.selectedWorkspace = WORKSPACE_B
  finishEncoding()
  await uploading
  expect(scopedCalls()).toHaveLength(1)
  expect(scopedCalls()[0].workspaceId).toBe(WORKSPACE_A)
  expect(scopedCalls()[0].body?.image).toBe('aW1hZ2U=')
})
