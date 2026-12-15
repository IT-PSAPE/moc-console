import { afterAll, beforeAll, beforeEach, describe, expect, test, vi } from 'vitest'
import type { ZoomProviderMeeting } from '@moc/types/streams/zoom'
import { cleanupFixture, databaseUrl, fixture, fixtureMoc, pool, providerFetch, resetFixture, runPlatform, setupFixture } from './zoom-canonical-fixture'
import { registerProviderNotificationRoutes, withTelegramCapture } from './provider-notification-fixture'
import { announceMeetingCreated } from '../../../../../apps/api/server/notifications/created-announcement'
import { processOutboxEvent } from '../../../../../apps/api/server/notifications/outbox'

vi.doMock('../../../../../apps/console/src/lib/moc-client', () => ({ moc: fixtureMoc }))
vi.doMock('../../../../../apps/console/src/data/notify-event', () => ({ notifyMeetingCreated: vi.fn(async () => undefined), notifyMeetingUpdated: vi.fn(async () => undefined) }))
const { createZoomMeeting, updateZoomMeeting } = await import('../../../../../apps/console/src/data/mutate-zoom')
const { syncZoomMeetings } = await import('../../../../../apps/console/src/data/zoom-meeting-sync')
const { fetchZoomMeetings } = await import('../../../../../apps/console/src/data/fetch-zoom')
const { createProviderCreateAttempt, ProviderCreateOutcomeError } = await import('../../../../../apps/console/src/data/provider-create-attempt')
const { fetchPendingProviderCreations, retryProviderCreation } = await import('../../../../../apps/console/src/data/retry-provider-creation')
const { syncWorkspaceZoomMeetings } = await import('../../../../../apps/api/server/streams/zoom-meeting-sync')
const { zoomSyncStore } = await import('../../../../../apps/api/server/streams/zoom-sync-store')
const { runStreamSync } = await import('../../../../../apps/api/server/streams/run-stream-sync')
const { getOverviewMeetingOccurrences } = await import('../../../../../apps/console/src/features/overview/overview-meeting-occurrences')
const nativeFetch = globalThis.fetch
const suite = databaseUrl ? describe : describe.skip
const params = { topic: 'Canonical meeting', description: 'full agenda '.repeat(70), startTime: '2099-01-20T12:00:00.000Z', duration: 60, timezone: 'UTC', recurrenceType: 'weekly' as const, recurrenceInterval: 1, recurrenceDays: '2,4', waitingRoom: true, muteOnEntry: true, continuousChat: false }
function remote(id = 93000000001): ZoomProviderMeeting {
  return { id, topic: params.topic, agenda: params.description, type: 8, start_time: params.startTime, duration: 60, timezone: 'UTC', join_url: `https://zoom.example.test/j/${id}`, password: 'private-passcode', recurrence: { type: 2, repeat_interval: 1, weekly_days: '2,4', end_date_time: '2099-02-01T23:59:59Z' }, settings: { waiting_room: false, mute_upon_entry: false, continuous_meeting_chat: { enable: true } } }
}
function posts(): number { return fixture.calls.filter(call => call.method === 'POST').length }
function deletes(): number { return fixture.calls.filter(call => call.method === 'DELETE').length }

suite('Zoom canonical provider details through Console, actor API and PostgreSQL', () => {
  beforeAll(async () => { await setupFixture(); globalThis.fetch = providerFetch })
  beforeEach(resetFixture)
  afterAll(async () => { globalThis.fetch = nativeFetch; await cleanupFixture() })

  test('adopts full details rather than truncated summaries, false settings, passcode and finite recurrence', async () => {
    const detail = remote(); fixture.remote.set(detail.id, detail)
    const [meeting] = await syncZoomMeetings(fixture.workspaceId)
    expect(meeting).toMatchObject({ description: params.description, password: 'private-passcode', waitingRoom: false, muteOnEntry: false, continuousChat: true, recurrenceType: 'weekly', recurrenceDays: '2,4', recurrenceRule: detail.recurrence, providerDetailsVerified: true })
    expect(fixture.calls.map(call => call.path)).toEqual(['/users/me/meetings', `/meetings/${detail.id}`])
    expect(getOverviewMeetingOccurrences(meeting, new Date('2099-02-02T00:00:00Z'))).toEqual([])
    expect(getOverviewMeetingOccurrences(meeting, new Date('2099-01-20T00:00:00Z')).length).toBeGreaterThan(0)
  })

  test('the worker hydrates full canonical details and preserves sparse omitted settings', async () => {
    const detail = remote(); fixture.remote.set(detail.id, detail)
    const connection = await fixtureMoc.streams.getZoomConnection(fixture.workspaceId)
    if (!connection) throw new Error('Missing connection')
    const workerConnection = { workspaceId: fixture.workspaceId, zoomConnectionId: connection.id, connectedBy: fixture.userId, generation: connection.generation }
    await syncWorkspaceZoomMeetings(workerConnection, { ...zoomSyncStore, announceMeeting: async () => undefined })
    expect((await fetchZoomMeetings(fixture.workspaceId))[0]).toMatchObject({ description: params.description, password: 'private-passcode', recurrenceRule: detail.recurrence, waitingRoom: false })
    fixture.remote.set(detail.id, { id: detail.id, topic: 'Sparse detail', type: 8, recurrence: { type: 2 } })
    await syncWorkspaceZoomMeetings(workerConnection, { ...zoomSyncStore, announceMeeting: async () => undefined })
    expect((await fetchZoomMeetings(fixture.workspaceId))[0]).toMatchObject({ topic: 'Sparse detail', description: params.description, password: 'private-passcode', recurrenceRule: detail.recurrence, waitingRoom: false })
  })

  test('the sweep reports incomplete details and persists the confirmed meetings', async () => {
    const first = remote()
    const second = remote(first.id + 1)
    fixture.remote.set(first.id, first)
    fixture.remote.set(second.id, second)
    await syncZoomMeetings(fixture.workspaceId)
    fixture.remote.set(first.id, { ...first, topic: 'Unconfirmed title' })
    fixture.remote.set(second.id, { ...second, topic: 'Confirmed title' })
    fixture.failDetails = 1
    const connection = await fixtureMoc.streams.getZoomConnection(fixture.workspaceId)
    if (!connection) throw new Error('Missing connection')
    const workerConnection = { workspaceId: fixture.workspaceId, zoomConnectionId: connection.id, connectedBy: fixture.userId, generation: connection.generation }

    const summary = await runStreamSync({
      listYouTubeConnections: async () => ({ connections: [], failures: [], skipped: [] }),
      listZoomConnections: async () => ({ connections: [workerConnection], failures: [], skipped: [] }),
      now: Date.now,
      syncYouTube: async () => { throw new Error('Unexpected YouTube sync') },
      syncZoom: syncWorkspaceZoomMeetings,
    })

    expect(summary.zoom).toMatchObject({ synced: 0, failed: 1, reconciled: 1 })
    expect(summary.failures).toEqual([{ workspaceId: fixture.workspaceId, provider: 'zoom', reason: 'upstream_failed' }])
    const meetings = await fetchZoomMeetings(fixture.workspaceId)
    expect(meetings.find(m => m.zoomMeetingId === first.id)?.topic).toBe(first.topic)
    expect(meetings.find(m => m.zoomMeetingId === second.id)?.topic).toBe('Confirmed title')
  })

  test('a provider read cannot overwrite a human edit committed after its captured snapshot', async () => {
    const detail = remote(); fixture.remote.set(detail.id, detail)
    const [original] = await syncZoomMeetings(fixture.workspaceId)
    fixture.remote.set(detail.id, { ...detail, topic: 'Stale provider title' })
    fixture.detailHook = async () => { await runPlatform('updateZoomMeeting', { id: original.id, record: { topic: 'Concurrent local title' }, expectedUpdatedAt: original.updatedAt, generation: fixture.generation }) }
    expect((await syncZoomMeetings(fixture.workspaceId))[0].topic).toBe('Concurrent local title')
  })

  test('ordinary topic edits retain finite end policy and send no unrelated provider fields', async () => {
    const detail = remote(); fixture.remote.set(detail.id, detail)
    const [original] = await syncZoomMeetings(fixture.workspaceId)
    fixture.calls = []
    const result = await updateZoomMeeting(original, { topic: 'Edited topic' })
    expect(fixture.calls.find(call => call.method === 'PATCH')?.body).toEqual({ topic: 'Edited topic' })
    expect(result.meeting).toMatchObject({ topic: 'Edited topic', recurrenceRule: detail.recurrence, waitingRoom: false, password: 'private-passcode' })
    expect(result.reconciliationWarning).toBeNull()
  })

  test('weekly to monthly clears incompatible days and persists an explicit provider-matching seed day', async () => {
    const detail = remote(); fixture.remote.set(detail.id, detail)
    const [original] = await syncZoomMeetings(fixture.workspaceId)
    const result = await updateZoomMeeting(original, { recurrenceType: 'monthly' })
    expect(fixture.calls.find(call => call.method === 'PATCH')?.body).toMatchObject({ type: 8, recurrence: { type: 3, monthly_day: 20, end_date_time: detail.recurrence?.end_date_time } })
    expect(result.meeting).toMatchObject({ recurrenceType: 'monthly', recurrenceDays: '20', recurrenceRule: { type: 3, monthly_day: 20, end_date_time: detail.recurrence?.end_date_time } })
    expect(result.meeting.recurrenceRule).not.toHaveProperty('weekly_days')
  })

  test('creates from canonical POST details without a GET and persists account-overridden settings', async () => {
    const meeting = await createZoomMeeting(params, fixture.workspaceId)
    expect(meeting).toMatchObject({ waitingRoom: false, muteOnEntry: false, continuousChat: true, password: 'canonical-pass', providerDetailsVerified: true, recurrenceRule: { type: 2, end_times: 0 } })
    expect(fixture.calls.filter(call => call.method === 'GET')).toEqual([])
    expect(JSON.stringify(meeting)).not.toContain('host-secret')
  })

  test('failed ancillary details remain durably unverified across reload until refresh succeeds', async () => {
    fixture.partialPost = true; fixture.failDetails = 1
    const created = await createZoomMeeting(params, fixture.workspaceId)
    expect(created.providerDetailsVerified).toBe(false)
    const [reloaded] = await fetchZoomMeetings(fixture.workspaceId)
    expect(reloaded.reconciliationWarning).toContain('Refresh')
    expect(reloaded.providerDetailsVerified).toBe(false)
    const detail = fixture.remote.get(created.zoomMeetingId)!
    fixture.remote.set(created.zoomMeetingId, { id: detail.id, type: detail.type, recurrence: detail.recurrence, topic: detail.topic })
    expect((await syncZoomMeetings(fixture.workspaceId))[0]).toMatchObject({ providerDetailsVerified: false, reconciliationWarning: reloaded.reconciliationWarning })
    fixture.remote.set(created.zoomMeetingId, detail)
    const [reconciled] = await syncZoomMeetings(fixture.workspaceId)
    expect(reconciled).toMatchObject({ providerDetailsVerified: true, reconciliationWarning: null, password: 'canonical-pass', waitingRoom: false })
  })

  test('lost commit acknowledgement and failed readback preserve the chosen delivery across dispatch and reopen', async () => {
    const { selected, fallback } = await registerProviderNotificationRoutes(pool!, fixture.workspaceId, 'meeting.created')
    const attempt = createProviderCreateAttempt()
    fixture.loseInsertAck = true; fixture.failRecoveryRead = true
    await expect(createZoomMeeting({ ...params, createAttempt: attempt, notifyDestinations: [selected] }, fixture.workspaceId)).rejects.toMatchObject({ name: 'ProviderCreateOutcomeError', attempt: { stage: 'persisting' } })
    expect(attempt.remoteIds.meetingId).toBeTruthy()
    expect(posts()).toBe(1); expect(deletes()).toBe(0); expect(fixture.remote.size).toBe(1)
    expect((await pool?.query('SELECT id FROM public.zoom_meetings WHERE workspace_id=$1', [fixture.workspaceId]))?.rowCount).toBe(1)
    await withTelegramCapture(async deliveries => {
      const key = 'meeting.created:' + attempt.localId
      expect(await processOutboxEvent(key)).toMatchObject({ dispatched: 1 })
      fixture.failRecoveryRead = false
      const [pending] = await fetchPendingProviderCreations(fixture.workspaceId)
      const retried = await retryProviderCreation(pending)
      if (retried.provider !== 'zoom') throw new Error('Expected a meeting')
      const saved = retried.meeting
      expect(saved.id).toBe(attempt.localId); expect(pending.remoteIds).toEqual(attempt.remoteIds)
      expect(await announceMeetingCreated({ workspaceId: fixture.workspaceId, meetingId: saved.id, topic: saved.topic, joinUrl: saved.joinUrl, startTime: saved.startTime, destinations: [fallback], telegramActor: { source: 'unknown' } })).toMatchObject({ attempted: 0 })
      const outbox = await pool!.query('SELECT payload FROM public.notification_outbox WHERE event_key=$1', [key])
      expect(outbox.rows).toMatchObject([{ payload: { destinations: [selected] } }])
      expect(deliveries).toEqual([selected])
    })
    expect(posts()).toBe(1); expect(deletes()).toBe(0)
    expect((await fetchZoomMeetings(fixture.workspaceId))).toHaveLength(1)
  })

  test('a registered topic closing after creation does not redirect to a default group', async () => {
    const { selected } = await registerProviderNotificationRoutes(pool!, fixture.workspaceId, 'meeting.created')
    const meeting = await createZoomMeeting({ ...params, notifyDestinations: [selected] }, fixture.workspaceId)
    await pool!.query('UPDATE public.telegram_group_topics SET closed=true WHERE group_chat_id=$1 AND thread_id=$2', [selected.groupChatId, selected.threadId])
    await withTelegramCapture(async deliveries => {
      expect(await processOutboxEvent('meeting.created:' + meeting.id)).toMatchObject({ dispatched: 1 })
      expect(deliveries).toEqual([])
    })
  })

  test('a sync leaves a known Console meeting for its explicit notification receipt', async () => {
    const { selected } = await registerProviderNotificationRoutes(pool!, fixture.workspaceId, 'meeting.created')
    const connection = await fixtureMoc.streams.getZoomConnection(fixture.workspaceId)
    if (!connection) throw new Error('Missing connection')
    fixture.partialPost = true
    fixture.detailHook = async () => {
      const result = await syncWorkspaceZoomMeetings(
        { workspaceId: fixture.workspaceId, zoomConnectionId: connection.id, connectedBy: fixture.userId, generation: connection.generation },
        { ...zoomSyncStore, announceMeeting: async () => undefined },
      )
      expect(result.adopted).toBe(0)
      expect(await fetchZoomMeetings(fixture.workspaceId)).toEqual([])
    }
    const meeting = await createZoomMeeting({ ...params, notifyDestinations: [selected] }, fixture.workspaceId)
    await withTelegramCapture(async deliveries => {
      expect(await processOutboxEvent('meeting.created:' + meeting.id)).toMatchObject({ dispatched: 1 })
      expect(deliveries).toEqual([selected])
    })
  })

  test('a creation with no explicit selection uses workspace routes even after a legacy wake', async () => {
    const { selected, fallback } = await registerProviderNotificationRoutes(pool!, fixture.workspaceId, 'meeting.created')
    const meeting = await createZoomMeeting(params, fixture.workspaceId)
    await withTelegramCapture(async deliveries => {
      expect(await announceMeetingCreated({ workspaceId: fixture.workspaceId, meetingId: meeting.id, topic: meeting.topic, joinUrl: meeting.joinUrl, startTime: meeting.startTime, destinations: [selected], telegramActor: { source: 'unknown' } })).toMatchObject({ dispatched: 1 })
      expect(deliveries).toEqual([fallback])
    })
  })

  test('a definitive permission rejection keeps its typed failure and allows a fresh authorized retry', async () => {
    fixture.rejectPost = true
    const attempt = createProviderCreateAttempt()
    await expect(createZoomMeeting({ ...params, createAttempt: attempt }, fixture.workspaceId)).rejects.toMatchObject({ name: 'ProviderRequestError', code: 'forbidden', status: 403 })
    expect(posts()).toBe(0); expect(attempt.stage).toBe('ready')
    fixture.rejectPost = false
    await createZoomMeeting({ ...params, createAttempt: attempt }, fixture.workspaceId)
    expect(posts()).toBe(1)
  })

  test('an unconfirmed external POST stays saved and a retry adopts the meeting Zoom already made', async () => {
    fixture.unknownPost = true
    const attempt = createProviderCreateAttempt()
    let failure: unknown
    try { await createZoomMeeting({ ...params, createAttempt: attempt }, fixture.workspaceId) } catch (error) { failure = error }
    expect(failure).toBeInstanceOf(ProviderCreateOutcomeError)
    expect(failure).toMatchObject({ message: "Zoom didn't respond. Retry checks Zoom before creating it again.", attempt: { stage: 'unconfirmed' } })
    expect((await fetchPendingProviderCreations(fixture.workspaceId))).toMatchObject([{ id: attempt.id, stage: 'unconfirmed', draft: { topic: 'Canonical meeting' } }])
    fixture.unknownPost = false
    const [pending] = await fetchPendingProviderCreations(fixture.workspaceId)
    const result = await retryProviderCreation(pending)
    expect(result).toMatchObject({ provider: 'zoom', meeting: { topic: 'Canonical meeting' } })
    expect(posts()).toBe(1); expect(fixture.remote.size).toBe(1); expect(deletes()).toBe(0)
    expect(await fetchZoomMeetings(fixture.workspaceId)).toHaveLength(1)
    expect(await fetchPendingProviderCreations(fixture.workspaceId)).toEqual([])
  })

  test('an unconfirmed POST that Zoom never made is created again on retry', async () => {
    fixture.unknownPost = true
    const attempt = createProviderCreateAttempt()
    await expect(createZoomMeeting({ ...params, createAttempt: attempt }, fixture.workspaceId)).rejects.toBeInstanceOf(ProviderCreateOutcomeError)
    fixture.remote.clear(); fixture.unknownPost = false
    await createZoomMeeting({ ...params, createAttempt: attempt }, fixture.workspaceId)
    expect(posts()).toBe(2); expect(fixture.remote.size).toBe(1); expect(await fetchZoomMeetings(fixture.workspaceId)).toHaveLength(1)
  })

  test.each(['weekly', 'monthly'] as const)('blank %s days are sent explicitly and stored as the provider accepts them', async recurrenceType => {
    const created = await createZoomMeeting({ ...params, recurrenceType, recurrenceDays: null }, fixture.workspaceId)
    const seed = new Date(params.startTime)
    const expected = recurrenceType === 'weekly' ? String(seed.getUTCDay() + 1) : String(seed.getUTCDate())
    expect(created.recurrenceDays).toBe(expected)
    expect(fixture.calls.find(call => call.method === 'POST')?.body?.recurrence).toMatchObject(recurrenceType === 'weekly' ? { weekly_days: expected, end_times: 0 } : { monthly_day: Number(expected), end_times: 0 })
  })

  test('advanced monthly rules and concrete moved/cancelled occurrences remain authoritative', async () => {
    const detail = { ...remote(), recurrence: { type: 3 as const, repeat_interval: 1, monthly_week: -1, monthly_week_day: 6, end_times: 2 }, occurrences: [{ occurrence_id: 'moved', start_time: '2099-01-28T17:00:00Z', duration: 30, status: 'available' }, { occurrence_id: 'cancelled', start_time: '2099-02-27T12:00:00Z', duration: 60, status: 'deleted' }] }
    fixture.remote.set(detail.id, detail)
    const [adopted] = await syncZoomMeetings(fixture.workspaceId)
    expect(adopted).toMatchObject({ recurrenceType: 'monthly', recurrenceDays: null, recurrenceRule: detail.recurrence })
    expect(getOverviewMeetingOccurrences(adopted, new Date('2099-01-20T00:00:00Z'), 50).map(row => row.date.toISOString())).toEqual(['2099-01-28T17:00:00.000Z'])
    const edited = await updateZoomMeeting(adopted, { topic: 'Advanced monthly topic edit' })
    expect(edited.meeting.recurrenceRule).toEqual(detail.recurrence)
    expect(fixture.calls.find(call => call.method === 'PATCH')?.body).toEqual({ topic: 'Advanced monthly topic edit' })
  })

  test('a held old-generation provider reply cannot update or republish a replacement connection', async () => {
    const detail = remote(); fixture.remote.set(detail.id, detail)
    const [original] = await syncZoomMeetings(fixture.workspaceId)
    const generation = fixture.generation
    fixture.remote.set(detail.id, { ...detail, topic: 'Old connection response' })
    fixture.detailHook = async () => { await pool?.query("UPDATE moc_private.integration_oauth_lifecycles SET generation=gen_random_uuid() WHERE provider='zoom' AND workspace_id=$1", [fixture.workspaceId]) }
    try {
      await expect(syncZoomMeetings(fixture.workspaceId)).rejects.toMatchObject({ code: 'stale_connection' })
      expect((await fetchZoomMeetings(fixture.workspaceId))[0]).toMatchObject({ id: original.id, topic: original.topic })
    } finally { await pool?.query("UPDATE moc_private.integration_oauth_lifecycles SET generation=$2 WHERE provider='zoom' AND workspace_id=$1", [fixture.workspaceId, generation]) }
  })

  test('a definite precommit rejection with proven absence still cleans up and permits a fresh safe retry', async () => {
    const attempt = createProviderCreateAttempt(); fixture.definiteInsertReject = true
    await expect(createZoomMeeting({ ...params, createAttempt: attempt }, fixture.workspaceId)).rejects.toMatchObject({ status: 400 })
    expect(attempt).toMatchObject({ stage: 'ready', remoteIds: {} }); expect(deletes()).toBe(1); expect(fixture.remote.size).toBe(0)
    fixture.definiteInsertReject = false
    await createZoomMeeting({ ...params, createAttempt: attempt }, fixture.workspaceId)
    expect(fixture.remote.size).toBe(1); expect((await fetchZoomMeetings(fixture.workspaceId))).toHaveLength(1)
  })
})
