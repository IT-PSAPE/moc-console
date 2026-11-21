import { recordInput, recordsInput, emptyInput, STREAM_FIELDS, MEETING_FIELDS, STREAM_INSERT_FIELDS, MEETING_INSERT_FIELDS } from "../streams/record-input.js"
import { setRecordRequest } from "./record-request.js"
import type { QueryResultRow } from "pg"
import type { PlatformContext, PlatformOperation } from "./context.js"
import { objectInput, optionalUuidField, timestampField, uuidField } from "./input.js"
import { STREAM_READ_COLUMNS as STREAM_COLUMNS, MEETING_READ_COLUMNS as MEETING_COLUMNS } from "../streams/read-columns.js"
import { insertProviderRecord, upsertProviderRecord, updateProviderRecord, databaseValue } from "../streams/provider-record-write.js"
import { toStream, toMeeting, toYouTubeConnection, toZoomConnection } from "../streams/public-records.js"
import { assertIntegrationGeneration, captureIntegrationGeneration } from "@moc/backend/integrations/connection-generation"
import { youtubeDetailsOperations } from "./youtube-details.js"
import { providerCreateAttemptOperations } from "./provider-create-attempts.js"

type Row = QueryResultRow & Record<string, unknown>

const YOUTUBE_CONNECTION_COLUMNS = "id, workspace_id, channel_id, channel_title, presets, connected_by, created_at, token_expires_at, status, public.integration_connection_generation('youtube',workspace_id) AS generation"
const ZOOM_CONNECTION_COLUMNS = "id, workspace_id, zoom_user_id, email, display_name, connected_by, created_at, status, public.integration_connection_generation('zoom',workspace_id) AS generation"

async function rows<T extends Row>(context: PlatformContext, query: string, params: readonly unknown[] = []): Promise<T[]> {
  const result = await context.db.query<T>(query, [...params])
  return result.rows
}

async function listStreams(context: PlatformContext): Promise<unknown[]> {
  return (await rows(context, `SELECT ${STREAM_COLUMNS} FROM public.streams WHERE workspace_id = $1 ORDER BY created_at DESC`, [context.workspaceId])).map(toStream)
}

async function listMeetings(context: PlatformContext): Promise<unknown[]> {
  return (await rows(context, `SELECT ${MEETING_COLUMNS} FROM public.zoom_meetings WHERE workspace_id = $1 ORDER BY start_time ASC NULLS LAST`, [context.workspaceId])).map(toMeeting)
}

async function getById(context: PlatformContext, table: "streams" | "zoom_meetings", columns: string, id: string): Promise<unknown | null> {
  const [row] = await rows(context, `SELECT ${columns} FROM public.${table} WHERE workspace_id = $1 AND id = $2 LIMIT 1`, [context.workspaceId, id])
  if (!row) return null
  return table === "streams" ? toStream(row) : toMeeting(row)
}

async function connection(context: PlatformContext, table: "youtube_connections" | "zoom_connections", columns: string): Promise<unknown | null> {
  const [row] = await rows(context, `SELECT ${columns} FROM public.${table} WHERE workspace_id = $1 LIMIT 1`, [context.workspaceId])
  if (!row) return null
  return table === "youtube_connections" ? toYouTubeConnection(row) : toZoomConnection(row)
}

async function deleteIds(context: PlatformContext, table: "streams" | "zoom_meetings", ids: string[], column: "id" | "youtube_broadcast_id"): Promise<null> {
  await context.db.query(`DELETE FROM public.${table} WHERE workspace_id = $1 AND ${column} = ANY($2::${column === "id" ? "uuid" : "text"}[])`, [context.workspaceId, ids])
  return null
}

async function insertStream(context: PlatformContext, record: Record<string, unknown>): Promise<null> {
  await insertProviderRecord(context, "streams", "youtube_broadcast_id", record, STREAM_INSERT_FIELDS)
  return null
}

async function updateRecordFields(context: PlatformContext, table: "streams" | "zoom_meetings", id: string, record: Record<string, unknown>, allowed: readonly string[], expectedUpdatedAt?: string): Promise<null> {
  const fields = Object.keys(record)
  if (!fields.length || fields.some((field) => !allowed.includes(field))) throw new Error("Invalid editable fields")
  const params = [context.workspaceId, id, ...fields.map((field) => databaseValue(field, record[field])), expectedUpdatedAt ?? null]
  const result = await context.db.query(
    `UPDATE public.${table} SET ${fields.map((field, index) => `${field}=$${index + 3}`).join(", ")}, updated_at=clock_timestamp()
     WHERE workspace_id=$1 AND id=$2 AND ($${params.length}::timestamptz IS NULL OR updated_at=$${params.length}::timestamptz) RETURNING id`, params,
  )
  if (!result.rows.length) throw Object.assign(new Error("This item changed after you opened it. Refresh before saving again."), { status: 409, code: "conflict" })
  return null
}

async function upsertStreams(context: PlatformContext, records: Record<string, unknown>[]): Promise<null> {
  const permission = await context.db.query<{ reveal: boolean }>("SELECT moc_private.current_user_can($1,'can_create') AS reveal", [context.workspaceId])
  for (const input of records) {
    const record = { ...input }
    if (!permission.rows[0]?.reveal) for (const field of ["stream_key", "ingestion_url"]) if (record[field] === null) delete record[field]
    if (!permission.rows[0]?.reveal) { await updateProviderRecord(context, "streams", "youtube_broadcast_id", record); continue }
    await upsertProviderRecord(context, "streams", "youtube_broadcast_id", record, {
      youtube_stream_id: "", description: "", thumbnail_url: null, is_for_kids: false,
      scheduled_start_time: null, actual_start_time: null, actual_end_time: null, stream_status: "created", stream_url: null,
      stream_key: null, ingestion_url: null, category_id: null, tags: [], latency_preference: "normal", enable_dvr: true,
      enable_embed: true, enable_auto_start: false, enable_auto_stop: true, playlist_id: null,
    })
  }
  return null
}

async function insertMeeting(context: PlatformContext, record: Record<string, unknown>): Promise<null> {
  const [connectionRow] = await rows<Row>(context, "SELECT id FROM public.zoom_connections WHERE workspace_id=$1 LIMIT 1", [context.workspaceId])
  if (!connectionRow) throw new Error("Zoom is not connected for this workspace")
  await insertProviderRecord(context, "zoom_meetings", "zoom_meeting_id", { ...record, zoom_connection_id: connectionRow.id }, MEETING_INSERT_FIELDS)
  return null
}

async function upsertMeetings(context: PlatformContext, records: Record<string, unknown>[]): Promise<null> {
  const [connectionRow] = await rows<Row>(context, "SELECT id FROM public.zoom_connections WHERE workspace_id=$1 LIMIT 1", [context.workspaceId])
  if (!connectionRow) throw new Error("Zoom is not connected for this workspace")
  for (const record of records) {
    await upsertProviderRecord(context, "zoom_meetings", "zoom_meeting_id", record, {
      topic: "Untitled", description: "", meeting_type: "scheduled", start_time: null, duration: 60, timezone: "UTC", join_url: null,
      recurrence_type: "none", recurrence_interval: null, recurrence_days: null,
    }, String(connectionRow.id))
  }
  return null
}

const list: PlatformOperation = { permission: "can_read", run: async (context, input) => { emptyInput(input); return listStreams(context) } }
const get: PlatformOperation = { permission: "can_read", run: async (context, input) => getById(context, "streams", STREAM_COLUMNS, uuidField(objectInput(input, ["id", "generation"]), "id")) }
const listZoomMeetings: PlatformOperation = { permission: "can_read", run: async (context, input) => { emptyInput(input); return listMeetings(context) } }
const getZoomMeeting: PlatformOperation = { permission: "can_read", run: async (context, input) => getById(context, "zoom_meetings", MEETING_COLUMNS, uuidField(objectInput(input, ["id", "generation"]), "id")) }
const getYouTubeConnection: PlatformOperation = { permission: "can_read", run: async (context, input) => { emptyInput(input); return connection(context, "youtube_connections", YOUTUBE_CONNECTION_COLUMNS) } }
const getZoomConnection: PlatformOperation = { permission: "can_read", run: async (context, input) => { emptyInput(input); return connection(context, "zoom_connections", ZOOM_CONNECTION_COLUMNS) } }
const STREAM_EDITABLE_FIELDS = ["title", "description", "thumbnail_url", "privacy_status", "is_for_kids", "scheduled_start_time", "category_id", "tags", "latency_preference", "enable_dvr", "enable_embed", "enable_auto_start", "enable_auto_stop", "playlist_id", "pending_metadata"] as const
const MEETING_EDITABLE_FIELDS = ["topic", "description", "meeting_type", "start_time", "duration", "timezone", "recurrence_type", "recurrence_interval", "recurrence_days", "waiting_room", "mute_on_entry", "continuous_chat", "join_url", "password", "recurrence_rule", "provider_occurrences", "provider_details_verified"] as const

function updateOperation(table: "streams" | "zoom_meetings", allowed: readonly string[]): PlatformOperation {
  return { permission: "can_update", run: async (context, input) => {
    const root = objectInput(input, ["id", "record", "expectedUpdatedAt", "generation"])
    const version = root.expectedUpdatedAt === undefined ? undefined : timestampField(root, "expectedUpdatedAt")
    return updateRecordFields(context, table, uuidField(root, "id"), objectInput(root.record, allowed), allowed, version)
  } }
}
const updateStreamOp = updateOperation("streams", STREAM_EDITABLE_FIELDS)
const deleteStreamOp: PlatformOperation = { permission: "can_delete", run: async (context, input) => deleteIds(context, "streams", [uuidField(objectInput(input, ["id", "generation"]), "id")], "id") }
const upsertStreamsOp: PlatformOperation = { permission: "can_update", run: async (context, input) => upsertStreams(context, recordsInput(input, "records", [...STREAM_FIELDS, "expected_updated_at"])) }
const deleteByBroadcastsOp: PlatformOperation = { permission: "can_delete", run: async (context, input) => { const root = objectInput(input, ["ids", "generation"]); return deleteIds(context, "streams", stringArray(root.ids), "youtube_broadcast_id") } }
const updatePresetsOp: PlatformOperation = { permission: "can_update", run: async (context, input) => { const root = objectInput(input, ["presets", "generation"]); await context.db.query("UPDATE public.youtube_connections SET presets=$2 WHERE workspace_id=$1", [context.workspaceId, root.presets]); return null } }
const updateMeetingOp = updateOperation("zoom_meetings", MEETING_EDITABLE_FIELDS)
const deleteMeetingOp: PlatformOperation = { permission: "can_delete", run: async (context, input) => deleteIds(context, "zoom_meetings", [uuidField(objectInput(input, ["id", "generation"]), "id")], "id") }
const upsertMeetingsOp: PlatformOperation = { permission: "can_update", run: async (context, input) => upsertMeetings(context, recordsInput(input, "records", [...MEETING_FIELDS, "expected_updated_at"])) }
const deleteMeetingsByIdsOp: PlatformOperation = { permission: "can_delete", run: async (context, input) => { const root = objectInput(input, ["ids", "generation"]); return deleteIds(context, "zoom_meetings", stringArray(root.ids), "id") } }
function stringArray(value: unknown): string[] {
  if (!Array.isArray(value) || value.some((item) => typeof item !== "string")) throw new Error("Invalid ids")
  return value as string[]
}

async function assertWriteGeneration(context: PlatformContext, provider: "youtube" | "zoom", input: unknown): Promise<void> {
  const root = objectInput(input, Object.keys(input && typeof input === "object" ? input : {}))
  const generation = root.generation === undefined ? await captureIntegrationGeneration(provider, context.workspaceId, context.db) : uuidField(root, "generation")
  await assertIntegrationGeneration(provider, context.workspaceId, generation, context.db)
}

function fenced(provider: "youtube" | "zoom", operation: PlatformOperation): PlatformOperation {
  return { ...operation, run: async (context, input) => {
    await assertWriteGeneration(context, provider, input)
    return operation.run(context, input)
  } }
}

function insertOperation(provider: "youtube" | "zoom", allowed: readonly string[], insert: typeof insertStream): PlatformOperation {
  return { permission: "can_create", run: async (context, input) => {
    const record = recordInput(input, "record", allowed)
    optionalUuidField(record, "request_id")
    await assertWriteGeneration(context, provider, input)
    return insert(context, record)
  } }
}

export const operations: Record<string, PlatformOperation> = {
  ...providerCreateAttemptOperations, ...youtubeDetailsOperations,
  setStreamRequest: { permission: "can_update", run: async (context, input) => { await setRecordRequest(context, "streams", input); return null } },
  setMeetingRequest: { permission: "can_update", run: async (context, input) => { await setRecordRequest(context, "zoom_meetings", input); return null } },
  list, get, listZoomMeetings, getZoomMeeting, getYouTubeConnection, getZoomConnection,
  insertStream: insertOperation("youtube", STREAM_INSERT_FIELDS, insertStream), updateStream: fenced("youtube", updateStreamOp), deleteStream: fenced("youtube", deleteStreamOp), upsertStreams: fenced("youtube", upsertStreamsOp),
  deleteStreamsByBroadcastIds: fenced("youtube", deleteByBroadcastsOp), updateYouTubePresets: fenced("youtube", updatePresetsOp),
  insertZoomMeeting: insertOperation("zoom", MEETING_INSERT_FIELDS, insertMeeting), updateZoomMeeting: fenced("zoom", updateMeetingOp), deleteZoomMeeting: fenced("zoom", deleteMeetingOp),
  upsertZoomMeetings: fenced("zoom", upsertMeetingsOp), deleteZoomMeetingsByIds: fenced("zoom", deleteMeetingsByIdsOp),
}
