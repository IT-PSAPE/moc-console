import type { YouTubeBroadcastSyncRow } from "@moc/utils/youtube-broadcast"
import { providerRequestError } from "@/lib/provider-request-error"
import { youtubeApiFetch } from "@/lib/youtube-client"

const BROADCAST_PART = "snippet,status,contentDetails"
const BROADCAST_STATUSES = ["upcoming", "active"] as const

type YouTubeBroadcastListResponse = {
  items?: YouTubeBroadcastSyncRow[]
  nextPageToken?: string
}

function isBroadcastRow(value: unknown): value is YouTubeBroadcastSyncRow {
  if (!value || typeof value !== "object") return false
  const broadcast = value as Partial<YouTubeBroadcastSyncRow>
  return typeof broadcast.id === "string" && broadcast.id.length > 0
    && typeof broadcast.snippet?.title === "string"
    && typeof broadcast.status?.privacyStatus === "string"
    && typeof broadcast.status?.lifeCycleStatus === "string"
}

function isBroadcastListPage(value: unknown): value is YouTubeBroadcastListResponse {
  if (!value || typeof value !== "object") return false
  const page = value as Partial<YouTubeBroadcastListResponse>
  return Array.isArray(page.items) && page.items.every(isBroadcastRow)
    && (page.nextPageToken === undefined || (typeof page.nextPageToken === "string" && page.nextPageToken.length > 0))
}

/** Reads every upcoming and active broadcast from YouTube, following all pages. */
export async function fetchYouTubeBroadcasts(workspaceId: string, generation: string, signal?: AbortSignal): Promise<YouTubeBroadcastSyncRow[]> {
  const broadcasts: YouTubeBroadcastSyncRow[] = []
  for (const broadcastStatus of BROADCAST_STATUSES) {
    let pageToken: string | undefined
    const seenPageTokens = new Set<string>()
    do {
      signal?.throwIfAborted()
      if (pageToken) {
        if (seenPageTokens.has(pageToken)) throw new Error("YouTube repeated a broadcast page. Review again to retry.")
        seenPageTokens.add(pageToken)
      }
      const pageParam = pageToken ? `&pageToken=${encodeURIComponent(pageToken)}` : ""
      const response = await youtubeApiFetch(`/liveBroadcasts?part=${BROADCAST_PART}&broadcastStatus=${broadcastStatus}&broadcastType=all&maxResults=50${pageParam}`, { workspaceId, generation, signal })
      if (!response.ok) throw await providerRequestError(response, "Failed to fetch broadcasts")
      const responseData: unknown = await response.json()
      if (!isBroadcastListPage(responseData)) throw new Error("YouTube returned an incomplete broadcast list. Review again to retry.")
      const data = responseData
      if (data.nextPageToken && seenPageTokens.has(data.nextPageToken)) throw new Error("YouTube repeated a broadcast page. Review again to retry.")
      broadcasts.push(...(data.items ?? []))
      pageToken = data.nextPageToken
    } while (pageToken)
  }
  return broadcasts
}
