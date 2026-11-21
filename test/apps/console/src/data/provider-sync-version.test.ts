import { beforeEach, expect, test, vi } from "vitest"
import type { Stream } from "@moc/types/streams/stream"
import type { ZoomMeeting } from "@moc/types/streams/zoom"

const version = "2026-11-18T12:00:00.123456Z"
const stream = { id: "stream", youtubeBroadcastId: "broadcast", youtubeStreamId: "ingestion", createdBy: "user", updatedAt: version, streamStatus: "created", actualEndTime: null } as Stream
const meeting = { id: "meeting", zoomMeetingId: 101, createdBy: "user", updatedAt: version, recurrenceType: "weekly", startTime: "2099-01-01T12:00:00Z" } as ZoomMeeting
const order: string[] = []
const listStreams = vi.fn(async () => { order.push("local-read"); return [stream] })
const listZoomMeetings = vi.fn(async () => { order.push("local-read"); return [meeting] })
const upsertStreams = vi.fn(async () => undefined)
const upsertZoomMeetings = vi.fn(async () => undefined)
const deleteMeetings = vi.fn()
const youtube = vi.fn()
const zoom = vi.fn()
vi.doMock("../../../../../apps/console/src/lib/moc-client", () => ({ moc: {
  auth: { getSession: async () => ({ user: { id: "user" } }) },
  streams: { getYouTubeConnection: async () => ({ generation: "generation" }), hydrateYouTubeBroadcasts: async () => [], listStreams, listZoomMeetings, upsertStreams, upsertZoomMeetings, getZoomConnection: async () => ({ id: "connection", generation: "zoom-generation" }), deleteZoomMeetingsByIds: deleteMeetings },
} }))
vi.doMock("../../../../../apps/console/src/lib/youtube-client", () => ({ youtubeApiFetch: youtube, fetchAuthenticatedChannelId: vi.fn() }))
vi.doMock("../../../../../apps/console/src/lib/zoom-client", () => ({ zoomApiFetch: zoom }))
vi.doMock("../../../../../apps/console/src/data/notify-event", () => ({ notifyStreamCreated: vi.fn(), notifyMeetingCreated: vi.fn() }))
const { syncStreamsFromYouTube } = await import("../../../../../apps/console/src/data/youtube-broadcast-sync")
const { syncZoomMeetings } = await import("../../../../../apps/console/src/data/zoom-meeting-sync")

beforeEach(() => { vi.clearAllMocks(); order.length = 0 })

test("Console YouTube sync captures the local version before fetching the provider and omits locally owned optional metadata", async () => {
  youtube.mockImplementation(async (path: string) => {
    order.push("provider-read")
    return Response.json({ items: path.includes("broadcastStatus=upcoming") ? [{ id: "broadcast", snippet: { title: "Provider title" }, status: { privacyStatus: "unlisted", lifeCycleStatus: "ready" }, contentDetails: { boundStreamId: "ingestion" } }] : [] })
  })
  await syncStreamsFromYouTube("workspace")
  expect(order[0]).toBe("local-read")
  const row = upsertStreams.mock.calls[0][0][0]
  expect(row).toMatchObject({ title: "Provider title", expected_updated_at: version })
  for (const key of ["stream_key", "ingestion_url", "category_id", "tags", "playlist_id"]) expect(row).not.toHaveProperty(key)
})

test.each([[1, "instant"], [2, "scheduled"], [3, "recurring_no_fixed"], [8, "recurring_fixed"]])("Console Zoom sync maps provider type %s and retains its pre-fetch local version", async (type, expected) => {
  zoom.mockImplementation(async (path:string) => { order.push("provider-read"); const detail={ id:101,type,topic:"Provider topic",recurrence:type===8?{type:2,repeat_interval:1,weekly_days:"6",end_times:0}:undefined };return Response.json(path.startsWith("/users/")?{meetings:[{id:101,type,topic:"Provider topic"}]}:detail) })
  await syncZoomMeetings("workspace")
  expect(order[0]).toBe("local-read")
  const row = upsertZoomMeetings.mock.calls[0][0][0]
  expect(row).toMatchObject({ meeting_type: expected, expected_updated_at: version })
  if (type === 3) {
    expect(row).not.toHaveProperty("recurrence_type")
    expect(row).not.toHaveProperty("recurrence_interval")
  } else {
    expect(row.recurrence_type).toBe(type === 8 ? "weekly" : "none")
    expect(row.recurrence_interval).toBe(type === 8 ? 1 : null)
  }
})

test("a missing read grant cannot delete meetings or apply a partial reconciliation", async () => {
  zoom.mockImplementation(async (path: string) => path.startsWith("/users/") ? Response.json({ meetings: [] }) : Response.json({ code: "reauth_required", error: "Reconnect Zoom to grant meeting read access" }, { status: 401 }))
  await expect(syncZoomMeetings("workspace")).rejects.toMatchObject({ code: "reauth_required", needsConnection: true })
  expect(deleteMeetings).not.toHaveBeenCalled()
  expect(upsertZoomMeetings).not.toHaveBeenCalled()
})

test("newly discovered Console resources explicitly request insert-only adoption", async () => {
  listStreams.mockResolvedValueOnce([])
  youtube.mockImplementation(async (path: string) => Response.json({ items: path.includes("broadcastStatus=upcoming") ? [{ id: "broadcast", snippet: { title: "New stream", scheduledStartTime: "2099-01-01T12:00:00Z" }, status: { privacyStatus: "unlisted", lifeCycleStatus: "ready" } }] : [] }))
  await syncStreamsFromYouTube("workspace")
  expect(upsertStreams.mock.calls[0][0][0]).toHaveProperty("expected_updated_at", null)

  listZoomMeetings.mockResolvedValueOnce([])
  zoom.mockImplementation(async(path:string)=>Response.json(path.startsWith("/users/")?{meetings:[{id:101,type:3,topic:"New meeting"}]}:{id:101,type:3,topic:"New meeting"}))
  await syncZoomMeetings("workspace")
  expect(upsertZoomMeetings.mock.calls[0][0][0]).toHaveProperty("expected_updated_at", null)
})
