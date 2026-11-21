import { queryRows, withActor } from "@moc/backend/database"
import { isUuid } from "./notifications/signed-ingest.js"
import { STREAM_READ_COLUMNS, MEETING_READ_COLUMNS } from "./streams/read-columns.js"

export type ProviderRecordsResource = "youtube-streams" | "zoom-meetings"
export type ProviderRecordsProvider = "youtube" | "zoom"

export const PROVIDER_RECORDS_PATH = "/moc-records"

export type ProviderRecordsResult = {
  body: { error: string } | { records: unknown[] }
  status: 200 | 400
}

export type ProviderRecordsReader = (
  resource: ProviderRecordsResource,
  workspaceId: string,
  id: string | null,
  userId?: string,
) => Promise<unknown[]>

export async function readProviderRecords(
  resource: ProviderRecordsResource,
  workspaceId: string,
  id: string | null,
  userId?: string,
): Promise<unknown[]> {
  const columns = resource === "zoom-meetings" ? MEETING_READ_COLUMNS.replace("zoom_meeting_id,", "zoom_meeting_id::double precision AS zoom_meeting_id,") : STREAM_READ_COLUMNS
  const table = resource === "zoom-meetings" ? "zoom_meetings" : "streams"
  const order = resource === "zoom-meetings" ? "start_time ASC NULLS LAST" : "created_at DESC"
  const sql = `SELECT ${columns} FROM public.${table} WHERE workspace_id=$1 AND ($2::uuid IS NULL OR id=$2::uuid) ORDER BY ${order}`
  const params = [workspaceId, id]
  if (userId) return withActor({ userId, workspaceId, role: "moc_app" }, async (db) => (await db.query(sql, params)).rows)
  return queryRows(sql, params)
}

export async function resolveProviderRecordsResponse(
  provider: ProviderRecordsProvider,
  path: string,
  workspaceId: string,
  readRecords: ProviderRecordsReader = readProviderRecords,
  userId?: string,
): Promise<ProviderRecordsResult> {
  const id = new URL(path, "https://moc.invalid").searchParams.get("id")
  if (id && !isUuid(id)) return { status: 400, body: { error: "Invalid record ID" } }

  const resource: ProviderRecordsResource = provider === "zoom" ? "zoom-meetings" : "youtube-streams"
  const records = await readRecords(resource, workspaceId, id, userId)
  return { status: 200, body: { records } }
}
