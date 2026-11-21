import type { PlatformContext } from "../platform/context.js"
import { optionalUuidField, timestampField } from "../platform/input.js"
import { validateRequestLink } from "../platform/record-request.js"

type Table = "streams" | "zoom_meetings"
type Identity = "youtube_broadcast_id" | "zoom_meeting_id"
const JSON_FIELDS = new Set(["recurrence_rule", "provider_occurrences", "pending_metadata"])
export function databaseValue(field: string, value: unknown): unknown {
  return JSON_FIELDS.has(field) && value !== null && value !== undefined ? JSON.stringify(value) : value
}

/** Replay of a known local identity never overwrites an accepted record. */
export async function insertProviderRecord(context: PlatformContext, table: Table, identity: Identity, record: Record<string, unknown>, allowed: readonly string[]): Promise<void> {
  await validateRequestLink(context, optionalUuidField(record, "request_id") ?? null)
  const source: Record<string, unknown> = { ...record, workspace_id: context.workspaceId, created_by: context.userId }
  const fields = Object.keys(source).filter((field) => allowed.includes(field) || field === "created_by")
  const result = await context.db.query(`INSERT INTO public.${table} (${fields.join(",")}) VALUES (${fields.map((_, index) => `$${index + 1}`).join(",")}) ON CONFLICT(id) DO NOTHING RETURNING id`, fields.map((field) => databaseValue(field, source[field])))
  if (result.rows.length) return
  const existing = await context.db.query(`SELECT ${identity} FROM public.${table} WHERE workspace_id=$1 AND id=$2`, [context.workspaceId, record.id])
  if (!existing.rows[0] || String(existing.rows[0][identity]) !== String(record[identity])) throw Object.assign(new Error("This creation identity belongs to another record. Review it before retrying."), { status: 409, code: "conflict" })
}

function assignments(table: Table, identity: Identity, provided: Record<string, unknown>, expression: (field: string) => string): string[] {
  const fields = Object.keys(provided).filter((field) => !["id", "workspace_id", "created_by", "zoom_connection_id", identity].includes(field))
  const updates = fields.map((field) => `${field}=${expression(field)}`)
  if (table === "streams" && "youtube_stream_id" in provided) {
    for (const field of ["stream_key", "ingestion_url"]) if (!(field in provided)) updates.push(`${field}=CASE WHEN public.streams.youtube_stream_id IS DISTINCT FROM ${expression("youtube_stream_id")} THEN NULL ELSE public.streams.${field} END`)
  }
  return updates
}

/** UPDATE-only members can reconcile existing rows without requiring INSERT RLS. */
export async function updateProviderRecord(context: PlatformContext, table: Table, identity: Identity, record: Record<string, unknown>): Promise<void> {
  const { expected_updated_at: expected, ...provided } = record
  const existing = await context.db.query(`SELECT id FROM public.${table} WHERE workspace_id=$1 AND ${identity}=$2 FOR UPDATE`, [context.workspaceId, provided[identity]])
  if (!existing.rows.length) throw Object.assign(new Error("Creating a newly discovered stream requires create permission"), { status: 403 })
  if (expected === null) return
  const fields = Object.keys(provided).filter((field) => !["id", "workspace_id", "created_by", "zoom_connection_id", identity].includes(field))
  const params: unknown[] = [context.workspaceId, provided[identity], ...fields.map((field) => databaseValue(field, provided[field]))]
  const updates = assignments(table, identity, provided, (field) => `$${fields.indexOf(field) + 3}`)
  if (!updates.length) return
  params.push(expected === undefined ? null : timestampField(record, "expected_updated_at"))
  await context.db.query(`UPDATE public.${table} SET ${updates.join(",")},updated_at=clock_timestamp() WHERE workspace_id=$1 AND ${identity}=$2 AND ($${params.length}::timestamptz IS NULL OR updated_at=$${params.length}::timestamptz)`, params)
}

export async function upsertProviderRecord(context: Pick<PlatformContext, "db" | "workspaceId" | "userId">, table: Table, identity: Identity, record: Record<string, unknown>, defaults: Record<string, unknown> = {}, connectionId?: string): Promise<void> {
  const { expected_updated_at: expectedVersion, ...provided } = record
  const hasSnapshot = expectedVersion !== undefined
  const expectedUpdatedAt = expectedVersion == null ? null : timestampField(record, "expected_updated_at")
  const source: Record<string, unknown> = { ...(table === "streams" ? { youtube_stream_id: "" } : {}), ...defaults, ...provided, workspace_id: context.workspaceId, created_by: provided.created_by ?? context.userId, ...(connectionId ? { zoom_connection_id: connectionId } : {}) }
  const fields = Object.keys(source)
  const updates = assignments(table, identity, provided, (field) => `EXCLUDED.${field}`)
  const params: unknown[] = fields.map((field) => databaseValue(field, source[field]))
  const placeholders = fields.map((_, index) => `$${index + 1}`).join(",")
  let conflict = "DO NOTHING"
  if (updates.length) {
    params.push(hasSnapshot, expectedUpdatedAt)
    conflict = `DO UPDATE SET ${updates.join(",")},updated_at=clock_timestamp() WHERE (NOT $${params.length - 1}::boolean OR public.${table}.updated_at=$${params.length}::timestamptz)`
  }
  await context.db.query(`INSERT INTO public.${table} (${fields.join(",")}) VALUES (${placeholders}) ON CONFLICT(workspace_id,${identity}) ${conflict}`, params)
}
