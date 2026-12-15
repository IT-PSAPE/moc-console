import type { ProviderCreateAttempt } from '@moc/types/streams/provider-create-attempt'
import { createMocClient } from '@moc/sdk'
import type { Stream } from '@moc/types/streams/stream'
import type { ZoomMeeting, ZoomProviderMeeting } from '@moc/types/streams/zoom'

export const WORKSPACE_A = '11111111-1111-4111-8111-111111111111'
export const WORKSPACE_B = '22222222-2222-4222-8222-222222222222'
type Call = { path: string; method: string; workspaceId: string | null; body: Record<string, unknown> | null; ifMatch: string | null }
export const fixture = {
  youtubeBroadcast: null as Record<string, unknown> | null,
  attempts: new Map<string, ProviderCreateAttempt>(),
  zoomProviderMeeting: null as ZoomProviderMeeting | null,
  selectedWorkspace: WORKSPACE_A,
  calls: [] as Call[],
  providerGate: null as Promise<void> | null,
  notificationGate: null as Promise<void> | null,
  failInsert: false,
  confirmedInsert: false,
  failNextStreamUpdate: false,
  insertedId: '',
  currentStream: null as Stream | null,
  currentMeeting: null as ZoomMeeting | null,
  youtubeRejection: null as { path: '/liveBroadcasts' | '/liveStreams'; status: number; code?: string; error: string } | null,
  failYouTubeCleanup: false,
  zoomRejection: null as { status: number; code: string; error: string } | null,
  listedBroadcasts: [] as Record<string, unknown>[],
  listedMeetings: [] as Record<string, unknown>[],
  failProviderList: false,
  localStreams: [] as Stream[],
  localMeetings: [] as ZoomMeeting[],
}

function providerPath(url: URL): string {
  const collapsed = url.searchParams.get('providerPath')
  return collapsed ? `/${collapsed}` : url.pathname.replace(/^\/api\/(youtube\/v3|zoom\/v2)/, '')
}

const fetchImpl: typeof fetch = async (input, options) => {
  const url = new URL(String(input), 'https://console.example.test')
  const body = typeof options?.body === 'string' ? JSON.parse(options.body) as Record<string, unknown> : null
  const headers = new Headers(options?.headers)
  const call: Call = { path: url.pathname + url.search, method: options?.method ?? 'GET', workspaceId: headers.get('X-MOC-Workspace'), body, ifMatch: headers.get('If-Match') }
  fixture.calls.push(call)
  if (url.pathname === '/api/auth/get-session') {
    return Response.json({ session: { id: 'session', userId: 'member', expiresAt: '2099-01-01' }, user: { id: 'member', email: 'member@example.test' } })
  }
  if (/\/api\/(youtube|zoom)\//.test(url.pathname)) {
    if (url.pathname.startsWith('/api/youtube/') && body && headers.get('Content-Type') !== 'application/json') {
      return Response.json({ code: 'invalid_request', error: 'Expected a JSON request' }, { status: 415 })
    }
    const gate = fixture.providerGate
    fixture.providerGate = null
    if (gate) await gate
    if (!call.workspaceId) return Response.json({ error: 'Missing workspace context' }, { status: 400 })
    const path = providerPath(url)
    if (fixture.youtubeRejection?.path === path && call.method === 'POST') {
      const { code, error, status } = fixture.youtubeRejection
      return Response.json({ code, error }, { status })
    }
    if (fixture.zoomRejection && path === '/users/me/meetings' && call.method === 'POST') return Response.json({ code: fixture.zoomRejection.code, error: fixture.zoomRejection.error }, { status: fixture.zoomRejection.status })
    if (fixture.failProviderList && call.method === 'GET' && (path === '/users/me/meetings' || (path === '/liveBroadcasts' && url.searchParams.has('broadcastStatus')))) return Response.json({ code: 'upstream_failed', error: 'Provider list unavailable' }, { status: 502 })
    if (fixture.failYouTubeCleanup && path === '/liveBroadcasts' && call.method === 'DELETE') return Response.json({ code: 'upstream_failed', error: 'Cleanup unavailable' }, { status: 502 })
    if (path === '/videoCategories') return Response.json({ items: [{ id: '22', snippet: { title: 'People', assignable: true } }] })
    if (path === '/playlistItems' && call.method === 'GET') return Response.json({ items: [] })
    if (path === '/playlists') return Response.json({ items: [{ id: 'playlist-a', snippet: { title: 'Workspace A' }, contentDetails: { itemCount: 2 } }] })
    if (path === '/liveBroadcasts' && call.method === 'POST') { fixture.youtubeBroadcast = { id: 'broadcast-a', ...body }; return Response.json(fixture.youtubeBroadcast) }
    if (path === '/liveStreams' && call.method === 'POST') return Response.json({ id: 'ingestion-a', cdn: { ingestionInfo: {} } })
    if (path === '/liveBroadcasts' && url.searchParams.has('broadcastStatus')) return Response.json({ items: url.searchParams.get('broadcastStatus') === 'upcoming' ? fixture.listedBroadcasts : [] })
    if (path === '/liveBroadcasts' && call.method === 'PUT') { fixture.youtubeBroadcast = { ...(fixture.youtubeBroadcast ?? {}), ...body }; return Response.json(fixture.youtubeBroadcast) }
    if (path === '/liveBroadcasts' && call.method === 'GET' && fixture.youtubeBroadcast) return Response.json({ items: [{ etag: 'broadcast-version', contentDetails: { boundStreamId: 'ingestion-a' }, ...fixture.youtubeBroadcast }] })
    if (path === '/liveBroadcasts' && call.method === 'GET') return Response.json({ items: [{ etag: 'broadcast-version', contentDetails: { boundStreamId: 'ingestion-a' }, snippet: { title: 'Workspace A', description: '', scheduledStartTime: '2099-01-01T12:00:00Z', thumbnails: {} }, status: { privacyStatus: 'unlisted', selfDeclaredMadeForKids: false } }] })
    if (path === '/videos' && call.method === 'GET') return Response.json({ items: [{ id: url.searchParams.get('id'), etag: 'video-version', snippet: { title: 'Workspace A', categoryId: '22', tags: [] } }] })
    if (path === '/users/me/meetings' && call.method === 'POST') {
      fixture.zoomProviderMeeting={...body,id:101,join_url:'https://zoom.example.test/101',password:null} as ZoomProviderMeeting
      return Response.json(fixture.zoomProviderMeeting)
    }
    if (path === '/meetings/101') {
      const current=fixture.currentMeeting
      const detail=fixture.zoomProviderMeeting??{id:101,type:current?.meetingType==='recurring_fixed'?8:2,topic:current?.topic??'Workspace A',agenda:current?.description??'',start_time:current?.startTime??'2099-01-01T12:00:00Z',duration:current?.duration??60,timezone:current?.timezone??'UTC',password:current?.password??null,recurrence:current?.recurrenceType==='weekly'?{type:2,repeat_interval:current.recurrenceInterval??1,weekly_days:current.recurrenceDays??'6',end_times:0}:undefined,settings:{waiting_room:current?.waitingRoom??true,mute_upon_entry:current?.muteOnEntry??true,continuous_meeting_chat:{enable:current?.continuousChat??false}}}
      if(call.method==='PATCH') fixture.zoomProviderMeeting={...detail,...body} as ZoomProviderMeeting
      return call.method==='PATCH'?Response.json({}):Response.json(detail)
    }
    if (path === '/users/me/meetings') return Response.json({ meetings: fixture.listedMeetings })
    return Response.json({})
  }
  if (url.pathname === '/api/platform/streams') {
    if (!call.workspaceId) return Response.json({ error: { message: 'Select a workspace' } }, { status: 400 })
    const operation = body?.operation
    if(operation==='getZoomConnection') return Response.json({id:'zoom-connection',generation:'zoom-generation',workspaceId:call.workspaceId})
    const command = body?.input as Record<string, unknown>
    if (operation === 'getYouTubeConnection') return Response.json({ id: 'youtube-connection', generation: 'youtube-generation', workspaceId: call.workspaceId })
    if (operation === 'beginProviderCreateAttempt') {
      let attempt = fixture.attempts.get(String(command.id))
      if (!attempt) {
        const now = new Date().toISOString()
        attempt = { ...command, workspaceId: call.workspaceId, stage: 'ready', remoteIds: {}, message: null, operation: null, revision: 1, draft: command.draft ?? null, createdBy: 'member', createdByName: null, createdAt: now, updatedAt: now } as ProviderCreateAttempt
        fixture.attempts.set(attempt.id, attempt)
      }
      return Response.json(attempt)
    }
    if (operation === 'checkpointProviderCreateAttempt') {
      const attempt = fixture.attempts.get(String(command.id))!
      Object.assign(attempt, command, { revision: attempt.revision + 1, updatedAt: new Date().toISOString() })
      return Response.json(attempt)
    }
    if (operation === 'acknowledgeProviderCreateAttempt') { const attempt = fixture.attempts.get(String(command.id)); if (attempt) attempt.stage = 'reviewed'; return Response.json(null) }
    if (operation === 'listProviderCreateAttempts') return Response.json([...fixture.attempts.values()].filter(attempt => attempt.stage !== 'complete' && attempt.stage !== 'reviewed'))
    if (operation === 'listYouTubePlaylists') return Response.json([{ id: 'playlist-a', title: 'Workspace A', itemCount: 2 }])
    if (operation === 'insertStream' || operation === 'insertZoomMeeting') {
      fixture.insertedId = (command.record as { id: string }).id
      if (fixture.failInsert) return Response.json({ error: { message: 'Connection lost' } }, { status: 500 })
    }
    if (operation === 'updateStream' && fixture.failNextStreamUpdate) {
      fixture.failNextStreamUpdate = false
      return Response.json({ error: { message: 'Connection lost' } }, { status: 500 })
    }
    if (operation === 'get' && fixture.currentStream) return Response.json(fixture.currentStream)
    if (operation === 'getZoomMeeting' && fixture.currentMeeting) return Response.json(fixture.currentMeeting)
    if ((operation === 'get' || operation === 'getZoomMeeting') && fixture.confirmedInsert && fixture.insertedId) {
      return Response.json({ id: fixture.insertedId, workspaceId: WORKSPACE_A, youtubeBroadcastId: 'broadcast-a', zoomMeetingId: 101 })
    }
    if (operation === 'list') return Response.json(fixture.localStreams)
    if (operation === 'listZoomMeetings') return Response.json(fixture.localMeetings)
    return Response.json(null)
  }
  if (url.pathname.startsWith('/api/notifications/')) {
    if (fixture.notificationGate) await fixture.notificationGate
    return Response.json({ ok: true, attempted: 1, dispatched: 1, failed: 0, pendingRetry: 0 })
  }
  throw new Error(`Unexpected test API call ${url.pathname}`)
}

export const fixtureMoc = createMocClient('', { fetchImpl })

export function resetProviderFixture(): void {
  fixture.youtubeBroadcast = null
  fixture.attempts.clear()
  fixture.zoomProviderMeeting = null
  fixture.selectedWorkspace = WORKSPACE_A
  fixture.calls = []
  fixture.providerGate = null
  fixture.notificationGate = null
  fixture.failInsert = false
  fixture.confirmedInsert = false
  fixture.failNextStreamUpdate = false
  fixture.insertedId = ''
  fixture.currentStream = null
  fixture.currentMeeting = null
  fixture.youtubeRejection = null
  fixture.failYouTubeCleanup = false
  fixture.zoomRejection = null
  fixture.listedBroadcasts = []
  fixture.listedMeetings = []
  fixture.failProviderList = false
  fixture.localStreams = []
  fixture.localMeetings = []
}

/** The saved creation a provider's flow most recently stored in this fixture. */
export function savedAttempt(provider: 'youtube' | 'zoom'): ProviderCreateAttempt | undefined {
  return [...fixture.attempts.values()].filter(attempt => attempt.provider === provider).at(-1)
}

export function providerCreates(path: string): number {
  return scopedCalls().filter(call => call.method === 'POST' && call.path.includes(path)).length
}

export function holdNextProviderRequest(): () => void {
  let release: () => void = () => undefined
  fixture.providerGate = new Promise<void>((resolve) => { release = resolve })
  return release
}

export function scopedCalls(): Call[] {
  return fixture.calls.filter(call => /\/api\/(youtube|zoom)\//.test(call.path) || call.path.startsWith('/api/platform/streams'))
}
