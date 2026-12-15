import type { Stream } from "@moc/types/streams/stream"
import type { YouTubeStreamDetails } from "@moc/types/streams/youtube"
type StreamStatus = Stream["streamStatus"]

export type YouTubeBroadcastSyncRow = {
  id: string
  snippet: {
    title: string
    description?: string
    thumbnails?: { default?: { url?: string } }
    /** When the broadcast was added to the channel's schedule. */
    publishedAt?: string
    scheduledStartTime?: string | null
    actualStartTime?: string | null
    actualEndTime?: string | null
  }
  status: { privacyStatus: string; madeForKids?: boolean; lifeCycleStatus: string }
  contentDetails?: {
    boundStreamId?: string
    enableDvr?: boolean
    enableEmbed?: boolean
    enableAutoStart?: boolean
    enableAutoStop?: boolean
    latencyPreference?: string
  }
}

export type StreamUpsertRow = {
  expected_updated_at?: string | null
  workspace_id: string
  youtube_broadcast_id: string
  youtube_stream_id?: string
  title: string
  description: string
  thumbnail_url: string | null
  privacy_status: string
  is_for_kids: boolean
  scheduled_start_time: string | null
  actual_start_time: string | null
  actual_end_time: string | null
  stream_status: StreamStatus
  stream_url: string
  enable_dvr?: boolean
  enable_embed?: boolean
  enable_auto_start?: boolean
  enable_auto_stop?: boolean
  latency_preference?: string
  created_by: string
  generation?: string
} & Partial<YouTubeStreamDetails>

export function youtubeWatchUrl(broadcastId: string): string {
  return `https://www.youtube.com/watch?v=${encodeURIComponent(broadcastId)}`
}

function mapLifecycleStatus(status: string): StreamStatus {
  if (status === "complete") return "complete"
  if (status === "live" || status === "liveStarting") return "live"
  if (status === "ready" || status === "testing" || status === "testStarting") return "ready"
  return "created"
}

/** Omitted provider parts remain omitted; inserts use database defaults. */
export function toStreamUpsertRow(broadcast: YouTubeBroadcastSyncRow, workspaceId: string, createdBy: string): StreamUpsertRow {
  const details = broadcast.contentDetails ?? {}
  return {
    workspace_id: workspaceId,
    youtube_broadcast_id: broadcast.id,
    ...(details.boundStreamId !== undefined ? { youtube_stream_id: details.boundStreamId } : {}),
    title: broadcast.snippet.title,
    description: broadcast.snippet.description ?? "",
    thumbnail_url: broadcast.snippet.thumbnails?.default?.url ?? null,
    privacy_status: broadcast.status.privacyStatus,
    is_for_kids: broadcast.status.madeForKids ?? false,
    scheduled_start_time: broadcast.snippet.scheduledStartTime ?? null,
    actual_start_time: broadcast.snippet.actualStartTime ?? null,
    actual_end_time: broadcast.snippet.actualEndTime ?? null,
    stream_status: mapLifecycleStatus(broadcast.status.lifeCycleStatus),
    stream_url: youtubeWatchUrl(broadcast.id),
    ...(details.enableDvr !== undefined ? { enable_dvr: details.enableDvr } : {}),
    ...(details.enableEmbed !== undefined ? { enable_embed: details.enableEmbed } : {}),
    ...(details.enableAutoStart !== undefined ? { enable_auto_start: details.enableAutoStart } : {}),
    ...(details.enableAutoStop !== undefined ? { enable_auto_stop: details.enableAutoStop } : {}),
    ...(details.latencyPreference !== undefined ? { latency_preference: details.latencyPreference } : {}),
    created_by: createdBy,
  }
}
