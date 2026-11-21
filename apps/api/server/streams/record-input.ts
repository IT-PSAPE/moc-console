import { objectInput } from "../platform/input.js"

export function recordInput(input: unknown, field: string, allowed: readonly string[]): Record<string, unknown> {
  const root = objectInput(input, [field, "generation"])
  return objectInput(root[field], allowed)
}

export function recordsInput(input: unknown, field: string, allowed: readonly string[]): Record<string, unknown>[] {
  const root = objectInput(input, [field, "generation"])
  const records = root[field]
  if (!Array.isArray(records)) throw new Error(`Invalid ${field}`)
  return records.map((record) => objectInput(record, allowed))
}

export function emptyInput(input: unknown): void {
  if (input === null) return
  objectInput(input, [])
}

export const STREAM_FIELDS = [
  "id", "workspace_id", "youtube_broadcast_id", "youtube_stream_id", "title", "description", "thumbnail_url",
  "privacy_status", "is_for_kids", "scheduled_start_time", "actual_start_time", "actual_end_time", "stream_status",
  "stream_url", "stream_key", "ingestion_url", "category_id", "tags", "latency_preference", "enable_dvr",
  "enable_embed", "enable_auto_start", "enable_auto_stop", "playlist_id", "pending_metadata",
] as const
export const MEETING_FIELDS = [
  "id", "workspace_id", "zoom_connection_id", "zoom_meeting_id", "topic", "description", "meeting_type", "start_time",
  "duration", "timezone", "join_url", "password", "recurrence_type", "recurrence_interval", "recurrence_days",
  "waiting_room", "mute_on_entry", "continuous_chat",
  "recurrence_rule", "provider_occurrences", "provider_details_verified",
] as const
export const STREAM_INSERT_FIELDS = [...STREAM_FIELDS, "request_id"] as const
export const MEETING_INSERT_FIELDS = [...MEETING_FIELDS, "request_id"] as const
