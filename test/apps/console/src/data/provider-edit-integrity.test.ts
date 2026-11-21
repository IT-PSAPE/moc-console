import { beforeEach, expect, test, vi } from 'vitest'
import type { Stream } from '@moc/types/streams/stream'
import type { ZoomMeeting } from '@moc/types/streams/zoom'

const original: Stream = {
  id: 'stream', workspaceId: 'workspace', youtubeBroadcastId: 'broadcast', youtubeStreamId: 'ingestion', title: 'Original title', description: 'Original description',
  thumbnailUrl: null, privacyStatus: 'unlisted', isForKids: false, scheduledStartTime: '2099-01-01T12:00:00.000Z', actualStartTime: null, actualEndTime: null,
  streamStatus: 'created', streamUrl: null, streamKey: null, ingestionUrl: null, categoryId: '22', tags: ['original'], latencyPreference: 'normal',
  enableDvr: true, enableEmbed: true, enableAutoStart: false, enableAutoStop: true, playlistId: null, createdBy: 'user', createdAt: '2026-01-01T00:00:00Z', updatedAt: '2026-01-01T00:00:00Z',
}
const meeting: ZoomMeeting = {
  id: 'meeting', workspaceId: 'workspace', zoomMeetingId: 101, topic: 'Original topic', description: '', meetingType: 'recurring_fixed',
  startTime: '2099-01-01T12:00:00.000Z', duration: 60, timezone: 'UTC', joinUrl: null, password: null, recurrenceType: 'weekly', recurrenceInterval: 2,
  recurrenceDays: '2,4', waitingRoom: true, muteOnEntry: true, continuousChat: false, createdBy: 'user', createdAt: original.createdAt, updatedAt: original.updatedAt,
}
let latest = original
const getStream = vi.fn(async () => latest)
const persistStream = vi.fn(async () => undefined)
const getMeeting = vi.fn(async () => meeting)
const persistMeeting = vi.fn(async () => undefined)
const youtube = vi.fn()
const zoom = vi.fn<(path: string, options: { method?: string; body?: string }) => Promise<Response>>()
const notify = vi.fn(async () => undefined)
const broadcast = {
  etag: 'provider-version',
  snippet: { title: original.title, description: 'Concurrent provider description', scheduledStartTime: original.scheduledStartTime, scheduledEndTime: '2099-01-01T13:00:00Z', categoryId: '22', thumbnails: { default: { url: 'image' } } },
  status: { privacyStatus: 'private', selfDeclaredMadeForKids: true, lifeCycleStatus: 'created' },
  contentDetails: { boundStreamId: 'ingestion', monitorStream: { enableMonitorStream: true, broadcastStreamDelayMs: 5000, embedHtml: '<iframe />' }, enableDvr: true, enableEmbed: true, enableAutoStart: false, enableAutoStop: false, latencyPreference: 'normal', recordFromStart: false, projection: '360' },
}

vi.doMock('../../../../../apps/console/src/lib/moc-client', () => ({ moc: { streams: { getYouTubeConnection: async () => ({ generation: "generation" }), getStream, updateStream: persistStream, getZoomMeeting: getMeeting, updateZoomMeeting: persistMeeting, getZoomConnection: async () => ({ id: 'connection', generation: 'generation' }) } } }))
vi.doMock('../../../../../apps/console/src/lib/youtube-client', () => ({ youtubeApiFetch: youtube, uploadThumbnail: vi.fn(), updateVideoMetadata: vi.fn(), addVideoToPlaylist: vi.fn() }))
vi.doMock('../../../../../apps/console/src/lib/zoom-client', () => ({ zoomApiFetch: zoom, revokeZoomToken: vi.fn() }))
vi.doMock('../../../../../apps/console/src/data/notify-event', () => ({ notifyStreamCreated: notify, notifyStreamUpdated: notify, notifyMeetingCreated: notify, notifyMeetingUpdated: notify }))
const { updateStream } = await import('../../../../../apps/console/src/data/mutate-streams')
const { updateZoomMeeting } = await import('../../../../../apps/console/src/data/mutate-zoom')

beforeEach(() => {
  vi.clearAllMocks()
  latest = original
  zoom.mockReset()
  let provider = { id: 101, topic: meeting.topic, type: 8, recurrence: { type: 2, repeat_interval: 2, weekly_days: '2,4', end_times: 0 } }
  zoom.mockImplementation(async (_path, options) => {
    if (options.method === 'PATCH') provider = { ...provider, ...JSON.parse(options.body ?? '{}') }
    return Response.json(provider)
  })
  youtube.mockImplementation(async (_path: string, options: { method?: string; body?: string }) => options.method === 'PUT' ? Response.json(JSON.parse(options.body ?? '{}')) : Response.json({ items: [broadcast] }))
})

function youtubePut(): { path: string; body: Record<string, unknown>; headers: Record<string, string> } {
  const call = youtube.mock.calls.find((call) => call[1].method === 'PUT')
  expect(call).toBeDefined()
  return { path: call?.[0] as string, body: JSON.parse(call?.[1].body as string) as Record<string, unknown>, headers: call?.[1].headers as Record<string, string> }
}

test('a stale title edit preserves concurrent privacy, description, kids and settings on YouTube and patches only title locally', async () => {
  latest = { ...original, privacyStatus: 'private', description: 'Concurrent local description', isForKids: true, enableAutoStop: false, updatedAt: '2026-01-02T00:00:00Z' }
  await updateStream(original, { ...original, title: 'New title' })
  const put = youtubePut()
  expect(put.path).toBe('/liveBroadcasts?part=snippet')
  expect(put.headers).toEqual({ 'If-Match': 'provider-version' })
  expect(put.body).toEqual({ id: 'broadcast', snippet: { title: 'New title', description: 'Concurrent provider description', scheduledStartTime: original.scheduledStartTime, scheduledEndTime: broadcast.snippet.scheduledEndTime, categoryId: '22' } })
  expect(persistStream).toHaveBeenCalledWith('stream', { title: 'New title' }, 'workspace', latest.updatedAt, 'generation')
})

test('same-field local conflicts stop before any provider request or local write', async () => {
  latest = { ...original, title: 'Newer saved title' }
  await expect(updateStream(original, { title: 'Stale edit' })).rejects.toThrow('changed after you opened')
  expect(youtube).not.toHaveBeenCalled()
  expect(persistStream).not.toHaveBeenCalled()
})

test('same-field provider conflicts and provider version races stop without local writes', async () => {
  youtube.mockResolvedValueOnce(Response.json({ items: [{ ...broadcast, snippet: { ...broadcast.snippet, title: 'Provider changed title' } }] }))
  await expect(updateStream(original, { title: 'Stale title' })).rejects.toThrow('changed after you opened')
  expect(youtube.mock.calls.some((call) => call[1].method === 'PUT')).toBe(false)
  youtube.mockResolvedValueOnce(Response.json({ items: [broadcast] })).mockResolvedValueOnce(Response.json({ code: 'conflict', error: 'Changed while saving' }, { status: 412 }))
  await expect(updateStream(original, { title: 'New title' })).rejects.toThrow('Changed while saving')
  expect(persistStream).not.toHaveBeenCalled()
})

test('settings edits preserve fresh monitor and other writable settings and omit read-only fields', async () => {
  await updateStream(original, { enableAutoStart: true })
  const put = youtubePut()
  expect(put.path).toBe('/liveBroadcasts?part=contentDetails')
  expect(put.body.contentDetails).toEqual({ monitorStream: { enableMonitorStream: true, broadcastStreamDelayMs: 5000 }, enableDvr: true, enableEmbed: true, enableAutoStart: true, enableAutoStop: false, latencyPreference: 'normal', recordFromStart: false, projection: '360' })
  expect(persistStream).toHaveBeenCalledWith('stream', { enable_auto_start: true }, 'workspace', original.updatedAt, 'generation')
})

test('a title-only recurring meeting update omits schedule, recurrence and settings from Zoom PATCH', async () => {
  await updateZoomMeeting(meeting, { ...meeting, topic: 'New topic' })
  const patch = zoom.mock.calls.find(call => call[1].method === 'PATCH')
  expect(JSON.parse(patch?.[1].body ?? '{}')).toEqual({ topic: 'New topic' })
  expect(persistMeeting).toHaveBeenCalledWith('meeting', expect.objectContaining({ topic: 'New topic', recurrence_rule: { type: 2, repeat_interval: 2, weekly_days: '2,4', end_times: 0 } }), 'workspace', meeting.updatedAt, 'generation')
})

test.each([{ end_times: 12 }, { end_times: 0 }, { end_date_time: '2099-06-01T00:00:00Z' }])('explicit recurrence edits retain the current provider termination policy %j', async (policy) => {
  zoom.mockResolvedValueOnce(Response.json({ id: 101, type: 8, recurrence: { type: 2, repeat_interval: 2, weekly_days: '2,4', ...policy } })).mockResolvedValueOnce(Response.json({}))
  await updateZoomMeeting(meeting, { recurrenceDays: '3' })
  const patch = zoom.mock.calls.find((call) => call[1]?.method === 'PATCH')
  expect(JSON.parse(patch?.[1]?.body)).toMatchObject({ recurrence: { type: 2, repeat_interval: 2, weekly_days: '3', ...policy } })
  if ('end_date_time' in policy) expect(JSON.parse(patch?.[1]?.body).recurrence).not.toHaveProperty('end_times')
})
