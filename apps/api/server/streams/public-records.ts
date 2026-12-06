import type { Stream, YouTubeConnection } from "@moc/types/streams/stream"
import type { ZoomMeeting, ZoomConnection } from "@moc/types/streams/zoom"
type Row = Record<string, unknown>

export function toStream(row: Row): Stream {
  return {
    requestId: row.request_id as string | null ?? null,
    id: row.id as string, workspaceId: row.workspace_id as string, youtubeBroadcastId: row.youtube_broadcast_id as string,
    youtubeStreamId: row.youtube_stream_id as string, title: row.title as string, description: row.description as string,
    thumbnailUrl: row.thumbnail_url as string | null, privacyStatus: row.privacy_status as Stream["privacyStatus"],
    isForKids: row.is_for_kids as boolean, scheduledStartTime: row.scheduled_start_time as string | null,
    actualStartTime: row.actual_start_time as string | null, actualEndTime: row.actual_end_time as string | null,
    streamStatus: row.stream_status as Stream["streamStatus"], streamUrl: row.stream_url as string | null,
    streamKey: row.stream_key as string | null, ingestionUrl: row.ingestion_url as string | null,
    pendingMetadata: row.pending_metadata as Stream["pendingMetadata"] ?? null,
    categoryId: row.category_id as string | null, tags: (row.tags as string[] | null) ?? [],
    latencyPreference: (row.latency_preference as Stream["latencyPreference"]) || "normal",
    enableDvr: row.enable_dvr as boolean, enableEmbed: row.enable_embed as boolean,
    enableAutoStart: row.enable_auto_start as boolean, enableAutoStop: row.enable_auto_stop as boolean,
    playlistId: row.playlist_id as string | null, createdBy: row.created_by as string,
    createdAt: row.created_at as string, updatedAt: row.updated_at as string,
  }
}

export function toMeeting(row: Row): ZoomMeeting {
  return {
    requestId: row.request_id as string | null ?? null,
    id: row.id as string, workspaceId: row.workspace_id as string, zoomMeetingId: Number(row.zoom_meeting_id),
    topic: row.topic as string, description: row.description as string, meetingType: row.meeting_type as ZoomMeeting["meetingType"],
    startTime: row.start_time as string | null, duration: row.duration as number, timezone: row.timezone as string,
    joinUrl: row.join_url as string | null, password: row.password as string | null,
    recurrenceType: row.recurrence_type as ZoomMeeting["recurrenceType"], recurrenceInterval: row.recurrence_interval as number | null,
    recurrenceDays: row.recurrence_days as string | null, waitingRoom: row.waiting_room as boolean,
    recurrenceRule: row.recurrence_rule as ZoomMeeting["recurrenceRule"] ?? null,
    providerOccurrences: row.provider_occurrences as ZoomMeeting["providerOccurrences"] ?? null,
    providerDetailsVerified: row.provider_details_verified === true,
    muteOnEntry: row.mute_on_entry as boolean, continuousChat: row.continuous_chat as boolean,
    createdBy: row.created_by as string, createdAt: row.created_at as string, updatedAt: row.updated_at as string,
  }
}

export function toYouTubeConnection(row: Row): YouTubeConnection {
  return {
    generation: row.generation as string,
    id: row.id as string, workspaceId: row.workspace_id as string, channelId: row.channel_id as string,
    channelTitle: row.channel_title as string, presets: row.presets as YouTubeConnection["presets"],
    connectedBy: row.connected_by as string, createdAt: row.created_at as string,
    tokenExpiresAt: row.token_expires_at as string, status: row.status as YouTubeConnection["status"],
  }
}

export function toZoomConnection(row: Row): ZoomConnection {
  return {
    generation: row.generation as string,
    id: row.id as string, workspaceId: row.workspace_id as string, zoomUserId: row.zoom_user_id as string,
    email: row.email as string, displayName: row.display_name as string, connectedBy: row.connected_by as string,
    createdAt: row.created_at as string, status: row.status as ZoomConnection["status"],
  }
}

