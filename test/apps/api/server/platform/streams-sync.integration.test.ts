import { randomUUID } from "node:crypto"
import { Pool } from "pg"
import { afterAll, beforeAll, describe, expect, test } from "vitest"
import { withActor } from "@moc/backend/database"
import { operations } from "../../../../../apps/api/server/platform/streams"
import { toStreamUpsertRow } from "../../../../../apps/api/server/streams/broadcast-row"
import { toZoomMeetingUpsertRow } from "../../../../../apps/api/server/streams/meeting-row"
import { youTubeSyncStore } from "../../../../../apps/api/server/streams/youtube-sync-store"
import { zoomSyncStore } from "../../../../../apps/api/server/streams/zoom-sync-store"
import type { Stream } from "@moc/types/streams/stream"
import type { ZoomMeeting } from "@moc/types/streams/zoom"

const databaseUrl = process.env.MOC_TEST_DATABASE_URL
const suite = databaseUrl ? describe : describe.skip
const pool = databaseUrl ? new Pool({ connectionString: databaseUrl }) : null
const userId = randomUUID()
const workspaceId = randomUUID()
const roleId = randomUUID()
const streamId = randomUUID()
const meetingId = randomUUID()
const connectionId = randomUUID()

async function run<T>(operation: keyof typeof operations, input: unknown): Promise<T> {
  return withActor({ userId, workspaceId, role: "moc_app" }, async (db) => operations[operation].run({ db, userId, workspaceId }, input) as Promise<T>)
}

suite("provider reconciliation preserves omitted fields and edit versions in PostgreSQL", () => {
  beforeAll(async () => {
    if (!pool) return
    process.env.DATABASE_URL = databaseUrl
    const email = `stream-sync-${userId}@example.test`
    await pool.query('INSERT INTO moc_auth."user" (id,name,email) VALUES ($1,\'Stream Sync\',$2)', [userId, email])
    await pool.query("INSERT INTO public.users (id,name,surname,email) VALUES ($1,'Stream','Sync',$2)", [userId, email])
    await pool.query("INSERT INTO public.workspaces (id,name,slug) VALUES ($1,$2,$3)", [workspaceId, `Stream Sync ${workspaceId}`, `stream-sync-${workspaceId}`])
    await pool.query("INSERT INTO public.roles (id,name,can_read,can_create,can_update,can_delete,can_manage_roles) VALUES ($1,$2,true,true,true,true,false)", [roleId, `stream-sync-${roleId}`])
    await pool.query("INSERT INTO public.workspace_users (workspace_id,user_id,role_id) VALUES ($1,$2,$3)", [workspaceId, userId, roleId])
    await pool.query("INSERT INTO public.streams (id,workspace_id,youtube_broadcast_id,youtube_stream_id,title,privacy_status,stream_key,ingestion_url,category_id,tags,playlist_id,created_by) VALUES ($1,$2,'sync-broadcast','ingestion','Original','unlisted','saved-secret','rtmp://saved','22',ARRAY['saved-tag'],'saved-playlist',$3)", [streamId, workspaceId, userId])
    await pool.query("INSERT INTO public.zoom_connections (id,workspace_id,zoom_user_id,email,display_name,token_expires_at,connected_by) VALUES ($1,$2,'sync-user',$3,'Sync User',now()+interval '1 day',$4)", [connectionId, workspaceId, email, userId])
    await pool.query("INSERT INTO public.zoom_meetings (id,workspace_id,zoom_connection_id,zoom_meeting_id,topic,meeting_type,recurrence_type,recurrence_interval,recurrence_days,waiting_room,created_by) VALUES ($1,$2,$3,101,'Original','recurring_fixed','weekly',2,'2,4',true,$4)", [meetingId, workspaceId, connectionId, userId])
  })

  afterAll(async () => {
    if (!pool) return
    await pool.query("DELETE FROM public.workspaces WHERE id=$1", [workspaceId])
    await pool.query('DELETE FROM moc_auth."user" WHERE id=$1', [userId])
    await pool.query("DELETE FROM public.roles WHERE id=$1", [roleId])
    await pool.end()
  })

  test("Console sparse stream sync retains credentials, category, tags and playlist, and rejects an older snapshot", async () => {
    const original = await run<Stream>("get", { id: streamId })
    expect(original.updatedAt).toMatch(/\.\d{6}Z$/)
    await run("upsertStreams", { records: [{ youtube_broadcast_id: original.youtubeBroadcastId, title: "Refreshed", privacy_status: "unlisted", expected_updated_at: original.updatedAt }] })
    const refreshed = await run<Stream>("get", { id: streamId })
    expect(refreshed).toMatchObject({ title: "Refreshed", streamKey: "saved-secret", ingestionUrl: "rtmp://saved", categoryId: "22", tags: ["saved-tag"], playlistId: "saved-playlist" })
    await run("updateStream", { id: streamId, record: { title: "Human edit", privacy_status: "private" }, expectedUpdatedAt: refreshed.updatedAt })
    await run("upsertStreams", { records: [{ youtube_broadcast_id: original.youtubeBroadcastId, title: "Stale provider result", privacy_status: "public", expected_updated_at: refreshed.updatedAt }] })
    expect(await run<Stream>("get", { id: streamId })).toMatchObject({ title: "Human edit", privacyStatus: "private" })
  })

  test("Console sparse Zoom sync retains recurrence and settings and skips snapshots superseded by edits", async () => {
    const original = await run<ZoomMeeting>("getZoomMeeting", { id: meetingId })
    await run("upsertZoomMeetings", { records: [{ zoom_meeting_id: 101, topic: "Refreshed", meeting_type: "recurring_fixed", expected_updated_at: original.updatedAt }] })
    const refreshed = await run<ZoomMeeting>("getZoomMeeting", { id: meetingId })
    expect(refreshed).toMatchObject({ topic: "Refreshed", recurrenceType: "weekly", recurrenceInterval: 2, recurrenceDays: "2,4", waitingRoom: true })
    await run("updateZoomMeeting", { id: meetingId, record: { topic: "Human edit" }, expectedUpdatedAt: refreshed.updatedAt })
    await run("upsertZoomMeetings", { records: [{ zoom_meeting_id: 101, topic: "Stale result", expected_updated_at: refreshed.updatedAt }] })
    expect((await run<ZoomMeeting>("getZoomMeeting", { id: meetingId })).topic).toBe("Human edit")
  })

  test("cron streams and Zoom use the same snapshot guard without replacing locally owned optional fields", async () => {
    const stream = await run<Stream>("get", { id: streamId })
    const broadcast = { id: stream.youtubeBroadcastId, snippet: { title: "Cron refresh" }, status: { privacyStatus: "private", lifeCycleStatus: "ready" }, contentDetails: { boundStreamId: "ingestion" } }
    const streamRow = { ...toStreamUpsertRow(broadcast, workspaceId, userId), expected_updated_at: stream.updatedAt }
    await youTubeSyncStore.upsertStreams([streamRow])
    expect(await run<Stream>("get", { id: streamId })).toMatchObject({ title: "Cron refresh", streamKey: "saved-secret", categoryId: "22", tags: ["saved-tag"], playlistId: "saved-playlist" })
    await youTubeSyncStore.upsertStreams([{ ...streamRow, title: "Old cron snapshot" }])
    expect((await run<Stream>("get", { id: streamId })).title).toBe("Cron refresh")

    const meeting = await run<ZoomMeeting>("getZoomMeeting", { id: meetingId })
    const meetingRow = { ...toZoomMeetingUpsertRow({ id: 101, topic: "Cron refresh", type: 3 }, workspaceId, connectionId, userId), expected_updated_at: meeting.updatedAt }
    await zoomSyncStore.upsertMeetings([meetingRow])
    expect(await run<ZoomMeeting>("getZoomMeeting", { id: meetingId })).toMatchObject({ topic: "Cron refresh", meetingType: "recurring_no_fixed", recurrenceType: "weekly", recurrenceInterval: 2, recurrenceDays: "2,4" })
    await zoomSyncStore.upsertMeetings([{ ...meetingRow, topic: "Old cron snapshot" }])
    expect((await run<ZoomMeeting>("getZoomMeeting", { id: meetingId })).topic).toBe("Cron refresh")
  })

  test("explicit null snapshots are insert-only while empty optional fields can be saved with a current version", async () => {
    await run("upsertStreams", { records: [{ youtube_broadcast_id: "sync-broadcast", title: "No snapshot", expected_updated_at: null }] })
    const current = await run<Stream>("get", { id: streamId })
    expect(current.title).toBe("Cron refresh")
    await run("upsertStreams", { records: [{ youtube_broadcast_id: "sync-broadcast", title: current.title, tags: [], playlist_id: null, expected_updated_at: current.updatedAt }] })
    expect(await run<Stream>("get", { id: streamId })).toMatchObject({ tags: [], playlistId: null, streamKey: "saved-secret" })
  })

  test("omitted snapshots retain legacy Console and cron upserts without resetting omitted metadata", async () => {
    await run("upsertStreams", { records: [{ youtube_broadcast_id: "sync-broadcast", title: "Legacy Console", privacy_status: "private" }] })
    await run("upsertZoomMeetings", { records: [{ zoom_meeting_id: 101, topic: "Legacy Console" }] })
    expect(await run<Stream>("get", { id: streamId })).toMatchObject({ title: "Legacy Console", streamKey: "saved-secret", categoryId: "22" })
    expect(await run<ZoomMeeting>("getZoomMeeting", { id: meetingId })).toMatchObject({ topic: "Legacy Console", recurrenceType: "weekly", recurrenceInterval: 2 })

    const streamRow = toStreamUpsertRow({ id: "sync-broadcast", snippet: { title: "Legacy cron" }, status: { privacyStatus: "private", lifeCycleStatus: "ready" } }, workspaceId, userId)
    const meetingRow = toZoomMeetingUpsertRow({ id: 101, topic: "Legacy cron", type: 3 }, workspaceId, connectionId, userId)
    await youTubeSyncStore.upsertStreams([streamRow])
    await zoomSyncStore.upsertMeetings([meetingRow])
    expect(await run<Stream>("get", { id: streamId })).toMatchObject({ title: "Legacy cron", streamKey: "saved-secret", categoryId: "22" })
    expect(await run<ZoomMeeting>("getZoomMeeting", { id: meetingId })).toMatchObject({ topic: "Legacy cron", recurrenceType: "weekly", recurrenceInterval: 2 })
    await youTubeSyncStore.upsertStreams([{ ...streamRow, title: "Insert only must skip", expected_updated_at: null }])
    await zoomSyncStore.upsertMeetings([{ ...meetingRow, topic: "Insert only must skip", expected_updated_at: null }])
    expect((await run<Stream>("get", { id: streamId })).title).toBe("Legacy cron")
    expect((await run<ZoomMeeting>("getZoomMeeting", { id: meetingId })).topic).toBe("Legacy cron")
  })

  test("explicit null snapshots adopt new rows while refusing conflicting repeat adoptions", async () => {
    await run("upsertStreams", { records: [{ youtube_broadcast_id: "new-adoption", title: "Adopted", expected_updated_at: null }] })
    await run("upsertStreams", { records: [{ youtube_broadcast_id: "new-adoption", title: "Stale adoption", expected_updated_at: null }] })
    expect((await run<Stream[]>("list", {})).find((item) => item.youtubeBroadcastId === "new-adoption")?.title).toBe("Adopted")
    await run("upsertZoomMeetings", { records: [{ zoom_meeting_id: 102, topic: "Adopted", expected_updated_at: null }] })
    await run("upsertZoomMeetings", { records: [{ zoom_meeting_id: 102, topic: "Stale adoption", expected_updated_at: null }] })
    expect((await run<ZoomMeeting[]>("listZoomMeetings", {})).find((item) => item.zoomMeetingId === 102)?.topic).toBe("Adopted")
  })
})
