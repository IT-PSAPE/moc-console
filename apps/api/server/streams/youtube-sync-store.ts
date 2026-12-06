import { captureIntegrationGeneration, assertIntegrationGeneration } from "@moc/backend/integrations/connection-generation"
import { hydrateYouTubeBroadcasts } from "./youtube-canonical.js"
import { upsertProviderRecord } from "./provider-record-write.js"
import type { YouTubeStreamDetails } from "@moc/types/streams/youtube"
import { announceStreamCreated } from "../notifications/created-announcement.js"
import { queryRows, withActor } from "@moc/backend/database"
import { proxyYouTubeApiRequest } from "../youtube-api.js"
import type { StreamReconciliationRow } from "./broadcast-reconciliation.js"
import type { StreamUpsertRow, YouTubeBroadcastSyncRow } from "./broadcast-row.js"

export type TrackedStreamRow = StreamReconciliationRow & { created_by: string; updated_at?: string; youtube_stream_id?: string }

export type AdoptedStreamRow = {
  id: string
  notified_at: string | null
  scheduled_start_time: string | null
  stream_url: string | null
  title: string
  youtube_broadcast_id: string
}

export type YouTubeSyncDependencies = {
  captureGeneration: (workspaceId: string) => Promise<string>
  hydrateDetails: (ids: string[], workspaceId: string, generation: string) => Promise<YouTubeStreamDetails[]>
  announceStream: (workspaceId: string, row: AdoptedStreamRow) => Promise<void>
  deleteStreams: (workspaceId: string, broadcastIds: string[], generation?: string) => Promise<void>
  fetchAuthenticatedChannelId: (workspaceId: string, generation?: string) => Promise<string | null>
  fetchBroadcastsByIds: (workspaceId: string, broadcastIds: string[], generation?: string) => Promise<YouTubeBroadcastSyncRow[]>
  fetchCurrentBroadcasts: (workspaceId: string, generation?: string) => Promise<YouTubeBroadcastSyncRow[]>
  now: () => Date
  readAdoptedStreams: (workspaceId: string, broadcastIds: string[]) => Promise<AdoptedStreamRow[]>
  readTrackedStreams: (workspaceId: string) => Promise<TrackedStreamRow[]>
  upsertStreams: (rows: StreamUpsertRow[]) => Promise<void>
}

const BROADCAST_PART = "snippet,status,contentDetails"

/** YouTube's documented ceiling on a comma-separated `id` filter. */
const ID_FILTER_LIMIT = 50

async function readBroadcasts(workspaceId: string, path: string, generation?: string): Promise<{ items?: YouTubeBroadcastSyncRow[]; nextPageToken?: string }> {
  const response = await proxyYouTubeApiRequest({ method: "GET", path, workspaceId, generation })
  return await response.json() as { items?: YouTubeBroadcastSyncRow[]; nextPageToken?: string }
}

/**
 * The broadcasts the channel is running now or is about to run. These are the
 * only ones a sweep may adopt as new streams.
 */
async function fetchCurrentBroadcasts(workspaceId: string, generation?: string): Promise<YouTubeBroadcastSyncRow[]> {
  const broadcasts: YouTubeBroadcastSyncRow[] = []
  for (const broadcastStatus of ["upcoming", "active"] as const) {
    let pageToken: string | undefined
    do {
      const pageParam = pageToken ? `&pageToken=${encodeURIComponent(pageToken)}` : ""
      const data = await readBroadcasts(
        workspaceId,
        `/liveBroadcasts?part=${BROADCAST_PART}&broadcastStatus=${broadcastStatus}&broadcastType=all&maxResults=50${pageParam}`, generation,
      )
      broadcasts.push(...(data.items ?? []))
      pageToken = data.nextPageToken
    } while (pageToken)
  }
  return broadcasts
}

/**
 * Reads named broadcasts, to settle the final status of streams already
 * tracked. Paging the `completed` list would instead cost one request per fifty
 * broadcasts the channel has EVER run, almost all of them already recorded as
 * finished. A deleted broadcast is simply absent from a successful response.
 */
async function fetchBroadcastsByIds(workspaceId: string, broadcastIds: string[], generation?: string): Promise<YouTubeBroadcastSyncRow[]> {
  const broadcasts: YouTubeBroadcastSyncRow[] = []
  for (let start = 0; start < broadcastIds.length; start += ID_FILTER_LIMIT) {
    const batch = broadcastIds.slice(start, start + ID_FILTER_LIMIT)
    // `broadcastType` and `maxResults` are only valid alongside a
    // `broadcastStatus` or `mine` filter, so an id lookup sends neither.
    const data = await readBroadcasts(workspaceId, `/liveBroadcasts?part=${BROADCAST_PART}&id=${batch.map(encodeURIComponent).join(",")}`, generation)
    broadcasts.push(...(data.items ?? []))
  }
  return broadcasts
}

export const youTubeSyncStore: YouTubeSyncDependencies = {
  captureGeneration: (workspaceId) => captureIntegrationGeneration("youtube", workspaceId),
  hydrateDetails: hydrateYouTubeBroadcasts,
  announceStream: async (workspaceId, row) => {
    await announceStreamCreated({
      workspaceId,
      streamId: row.id,
      title: row.title,
      scheduledStartTime: row.scheduled_start_time,
      streamUrl: row.stream_url,
      telegramActor: { source: "automation", name: "YouTube" },
    })
  },
  deleteStreams: async (workspaceId, broadcastIds, generation) => {
    if (broadcastIds.length === 0) return
    await withActor({ userId: null, workspaceId, role: "moc_worker", source: { kind: "integration", name: "YouTube" } }, async (client) => {
      const expected = generation ?? await captureIntegrationGeneration("youtube", workspaceId, client)
      await assertIntegrationGeneration("youtube", workspaceId, expected, client)
      await client.query("DELETE FROM public.streams WHERE workspace_id=$1 AND youtube_broadcast_id=ANY($2::text[])", [workspaceId, broadcastIds])
    })
  },
  fetchAuthenticatedChannelId: async (workspaceId, generation) => {
    const response = await proxyYouTubeApiRequest({ method: "GET", path: "/channels?part=id&mine=true", workspaceId, generation })
    const data = await response.json() as { items?: Array<{ id?: string }> }
    return data.items?.[0]?.id ?? null
  },
  fetchBroadcastsByIds,
  fetchCurrentBroadcasts,
  now: () => new Date(),
  readAdoptedStreams: async (workspaceId, broadcastIds) => {
    if (broadcastIds.length === 0) return []
    return queryRows<AdoptedStreamRow & import("pg").QueryResultRow>(
      "SELECT id,youtube_broadcast_id,title,scheduled_start_time,stream_url,notified_at FROM public.streams WHERE workspace_id=$1 AND youtube_broadcast_id=ANY($2::text[])",
      [workspaceId, broadcastIds],
    )
  },
  readTrackedStreams: async (workspaceId) => {
    return queryRows<TrackedStreamRow & import("pg").QueryResultRow>(
      "SELECT youtube_broadcast_id,youtube_stream_id,created_by,stream_status,actual_end_time,to_char(updated_at AT TIME ZONE 'UTC', 'YYYY-MM-DD\"T\"HH24:MI:SS.US\"Z\"') AS updated_at FROM public.streams WHERE workspace_id=$1", [workspaceId],
    )
  },
  upsertStreams: async (rows) => {
    if (rows.length === 0) return
    await withActor({ userId: null, workspaceId: null, role: "moc_worker", source: { kind: "integration", name: "YouTube" } }, async (client) => {
      for (const row of rows) {
        const { generation, ...record } = row
        const expected = generation ?? await captureIntegrationGeneration("youtube", row.workspace_id, client)
        await assertIntegrationGeneration("youtube", row.workspace_id, expected, client)
        await upsertProviderRecord({ db: client, workspaceId: row.workspace_id, userId: row.created_by }, "streams", "youtube_broadcast_id", record)
      }
    })
  },
}
