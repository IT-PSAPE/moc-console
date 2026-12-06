import { toStreamUpsertRow as toUpsertRow, type StreamUpsertRow, type YouTubeBroadcastSyncRow } from "@moc/utils/youtube-broadcast"
import type { Stream } from "@moc/types/streams/stream"
import { getCurrentWorkspaceId } from "./current-workspace"
import { moc } from "@/lib/moc-client"
import { fetchAuthenticatedChannelId, youtubeApiFetch } from "@/lib/youtube-client"
import { providerRequestError } from "@/lib/provider-request-error"
import { fetchStreams } from "./fetch-streams"
import { notifyStreamCreated } from "./notify-event"
import { getDeletedBroadcastIds, getUnfinishedTrackedBroadcastIds, isCurrentOrUpcomingBroadcast, type StreamReconciliationRow } from "./youtube-broadcast-reconciliation"

const BROADCAST_PART = "snippet,status,contentDetails"

/** YouTube's documented ceiling on a comma-separated `id` filter. */
const ID_FILTER_LIMIT = 50

async function fetchCurrentBroadcasts(workspaceId: string, generation: string): Promise<YouTubeBroadcastSyncRow[]> {
  const broadcasts: YouTubeBroadcastSyncRow[] = []
  const statuses = ["upcoming", "active"] as const
  for (const broadcastStatus of statuses) {
    let pageToken: string | undefined
    do {
      const pageParam = pageToken ? `&pageToken=${encodeURIComponent(pageToken)}` : ""
      const response = await youtubeApiFetch(`/liveBroadcasts?part=${BROADCAST_PART}&broadcastStatus=${broadcastStatus}&broadcastType=all&maxResults=50${pageParam}`, { workspaceId, generation })
      if (!response.ok) throw await providerRequestError(response, "Failed to fetch broadcasts")
      const data = await response.json() as { items?: YouTubeBroadcastSyncRow[]; nextPageToken?: string }
      broadcasts.push(...(data.items ?? []))
      pageToken = data.nextPageToken
    } while (pageToken)
  }
  return broadcasts
}

/**
 * Reads named broadcasts, to settle the final status of streams we already
 * track. Paging the `completed` list did this before, at a cost of one request
 * per fifty broadcasts the channel has EVER run — a bill that grows forever and
 * is almost entirely spent re-reading streams that were already recorded as
 * finished. An id lookup asks only about the handful still in flight.
 *
 * A broadcast that has been deleted on YouTube is simply absent from the
 * response; the local row is left as it is.
 */
async function fetchBroadcastsByIds(broadcastIds: string[], workspaceId: string, generation: string): Promise<YouTubeBroadcastSyncRow[]> {
  const broadcasts: YouTubeBroadcastSyncRow[] = []
  for (let start = 0; start < broadcastIds.length; start += ID_FILTER_LIMIT) {
    const batch = broadcastIds.slice(start, start + ID_FILTER_LIMIT)
    // `broadcastType` and `maxResults` are only valid alongside a
    // `broadcastStatus` or `mine` filter, so an id lookup sends neither.
    const response = await youtubeApiFetch(`/liveBroadcasts?part=${BROADCAST_PART}&id=${batch.map(encodeURIComponent).join(",")}`, { workspaceId, generation })
    if (!response.ok) throw await providerRequestError(response, "Failed to fetch broadcasts")
    const data = await response.json() as { items?: YouTubeBroadcastSyncRow[] }
    broadcasts.push(...(data.items ?? []))
  }
  return broadcasts
}

/**
 * Whether the connection still authenticates as the channel the workspace
 * recorded when it connected.
 *
 * This gates deletion. A lookup by id cannot say *why* a broadcast is missing,
 * and a connection repointed at another Google account answers for a channel
 * that has never heard of any of these broadcasts — so every tracked stream
 * would look deleted at once. Anything short of a confirmed match leaves the
 * rows alone: a stale row is a nuisance, a wrongly deleted one is gone.
 */
async function isConnectedToRecordedChannel(workspaceId: string, generation: string): Promise<boolean> {
  const [connectionResult, authenticatedChannelId] = await Promise.all([
    moc.streams.getYouTubeConnection(workspaceId),
    fetchAuthenticatedChannelId(workspaceId, generation),
  ])
  if (!connectionResult || !authenticatedChannelId) return false
  return connectionResult.generation === generation && connectionResult.channelId === authenticatedChannelId
}

export async function syncStreamsFromYouTube(requestedWorkspaceId?: string): Promise<Stream[]> {
  const workspaceId = requestedWorkspaceId ?? await getCurrentWorkspaceId()
  const session = await moc.auth.getSession()
  if (!session?.user) throw new Error("Not authenticated")

  const connection = await moc.streams.getYouTubeConnection(workspaceId)
  if (!connection) throw new Error("YouTube is not connected for this workspace")
  const generation = connection.generation
  const existingStreams = await fetchStreams(workspaceId)
  const currentBroadcasts = await fetchCurrentBroadcasts(workspaceId, generation)
  const trackedStreams: Array<StreamReconciliationRow & { created_by: string }> = existingStreams.map((stream) => ({
    actual_end_time: stream.actualEndTime,
    created_by: stream.createdBy,
    stream_status: stream.streamStatus,
    youtube_broadcast_id: stream.youtubeBroadcastId,
  }))
  const existingVersions = new Map(existingStreams.map((stream) => [stream.youtubeBroadcastId, stream.updatedAt]))
  const existingCreators = new Map(trackedStreams.map((row) => [row.youtube_broadcast_id, row.created_by]))

  const unfinishedIds = getUnfinishedTrackedBroadcastIds(trackedStreams, currentBroadcasts.map((broadcast) => broadcast.id))
  const lookedUpBroadcasts = unfinishedIds.length > 0 ? await fetchBroadcastsByIds(unfinishedIds, workspaceId, generation) : []
  const broadcasts = [...currentBroadcasts, ...lookedUpBroadcasts]
  const deletedIds = getDeletedBroadcastIds(unfinishedIds, lookedUpBroadcasts.map((broadcast) => broadcast.id))

  const now = new Date()
  // Keyed by broadcast id: one upsert may not touch the same row twice, and the
  // same broadcast can surface in more than one list.
  const payloads = new Map<string, StreamUpsertRow>()
  const adoptedBroadcastIds = new Set<string>()
  for (const broadcast of broadcasts) {
    const row = toUpsertRow(broadcast, workspaceId, existingCreators.get(broadcast.id) ?? session.user.id)
    // A stream we already track is always reconciled, so its status and end
    // time stay accurate once it goes live and finishes. One we do not track is
    // only taken on while it is current or upcoming.
    if (existingCreators.has(broadcast.id)) {
      payloads.set(broadcast.id, { ...row, expected_updated_at: existingVersions.get(broadcast.id) ?? null })
    } else if (isCurrentOrUpcomingBroadcast(row, now)) {
      payloads.set(broadcast.id, { ...row, expected_updated_at: null })
      adoptedBroadcastIds.add(broadcast.id)
    }
  }
  const needHydration = [...payloads.values()].filter((row) => {
    const existing = existingStreams.find((stream) => stream.youtubeBroadcastId === row.youtube_broadcast_id)
    return !existing || (row.youtube_stream_id !== undefined && row.youtube_stream_id !== existing.youtubeStreamId)
  })
  for (let start = 0; start < needHydration.length; start += ID_FILTER_LIMIT) {
    const details = await moc.streams.hydrateYouTubeBroadcasts(needHydration.slice(start, start + ID_FILTER_LIMIT).map((row) => row.youtube_broadcast_id), workspaceId, generation)
    for (const detail of details) {
      const row = payloads.get(detail.youtube_broadcast_id)!
      if (adoptedBroadcastIds.has(detail.youtube_broadcast_id)) Object.assign(row, detail)
      else Object.assign(row, { youtube_stream_id: detail.youtube_stream_id, stream_key: detail.stream_key, ingestion_url: detail.ingestion_url })
    }
  }
  if (payloads.size > 0) {
    const records = [...payloads.values()].map(({ created_by: createdBy, ...record }) => {
      void createdBy
      return record
    })
    await moc.streams.upsertStreams(records, workspaceId, generation)
  }
  // A stream that was still in flight and no longer exists on YouTube was
  // deleted there, so the local row goes with it. Streams already recorded as
  // finished are never looked up and so are never deleted: they stay as history.
  if (deletedIds.length > 0 && await isConnectedToRecordedChannel(workspaceId, generation)) {
    await moc.streams.deleteStreamsByBroadcastIds(deletedIds, workspaceId, generation)
  }

  const syncedStreams = await fetchStreams(workspaceId)
  // Only streams first adopted by this sync are announced. Existing broadcasts
  // never enter adoptedBroadcastIds, so a later sync cannot resend the backlog.
  for (const stream of syncedStreams) {
    if (adoptedBroadcastIds.has(stream.youtubeBroadcastId)) void notifyStreamCreated(stream.id)
  }
  return syncedStreams
}
