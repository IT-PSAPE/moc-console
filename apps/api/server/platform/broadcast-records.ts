import type { Broadcast, BroadcastItem, BroadcastKind, PublicBroadcast } from "@moc/types/broadcast/broadcast"
import { BROADCAST_MEDIA_BUCKET } from "@moc/types/broadcast/broadcast-constants"
import { makeUploadUrl } from "@moc/backend/storage/upload-protocol"
import type { PlatformContext } from "./context.js"

export type BroadcastRow = {
  id: string
  workspace_id: string
  created_by: string
  title: string
  description: string
  slug: string
  kind: BroadcastKind
  created_at: string | Date
  updated_at: string | Date
}

export type ItemRow = {
  id: string
  broadcast_id: string
  title: string
  sort_order: number
  storage_bucket: string
  storage_path: string
  mime_type: string
  file_size_bytes: number
  duration_seconds: number | null
  captions_path?: string | null
  created_at: string | Date
}

export const BROADCAST_FIELDS = `id, workspace_id, created_by, title, description, slug, kind,
  to_char(created_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS created_at,
  to_char(updated_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS updated_at`
export const ITEM_FIELDS = `id, broadcast_id, title, sort_order, storage_bucket, storage_path, mime_type, file_size_bytes, duration_seconds, captions_path,
  to_char(created_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS created_at`
export type BroadcastRecordRow = BroadcastRow & { items: ItemRow[] }
export const BROADCAST_WITH_ITEMS = `${BROADCAST_FIELDS}, COALESCE((
  SELECT jsonb_agg(item ORDER BY item.sort_order)
  FROM (SELECT ${ITEM_FIELDS} FROM public.broadcast_items WHERE broadcast_id = broadcasts.id) item
), '[]'::jsonb) AS items`

export function publicUrl(bucket: string, path: string): string {
  return makeUploadUrl(bucket, path)
}

export function isoTimestamp(value: string | Date): string {
  return value instanceof Date ? value.toISOString() : value
}

function mapItem(row: ItemRow): BroadcastItem {
  return {
    id: row.id,
    broadcastId: row.broadcast_id,
    title: row.title,
    sortOrder: row.sort_order,
    storageBucket: row.storage_bucket,
    storagePath: row.storage_path,
    publicUrl: publicUrl(row.storage_bucket, row.storage_path),
    mimeType: row.mime_type,
    fileSizeBytes: Number(row.file_size_bytes),
    durationSeconds: row.duration_seconds === null ? null : Number(row.duration_seconds),
    ...(row.captions_path ? { captions: { storagePath: row.captions_path, publicUrl: publicUrl(BROADCAST_MEDIA_BUCKET, row.captions_path) } } : {}),
    createdAt: isoTimestamp(row.created_at),
  }
}

export function mapBroadcast(row: BroadcastRow, items: ItemRow[]): Broadcast {
  return {
    id: row.id,
    workspaceId: row.workspace_id,
    createdBy: row.created_by,
    title: row.title,
    description: row.description,
    slug: row.slug,
    kind: row.kind,
    createdAt: isoTimestamp(row.created_at),
    updatedAt: isoTimestamp(row.updated_at),
    items: items.map(mapItem).sort((left, right) => left.sortOrder - right.sortOrder),
  }
}

export async function loadItems(context: PlatformContext, broadcastId: string): Promise<ItemRow[]> {
  const result = await context.db.query<ItemRow>(
    `SELECT ${ITEM_FIELDS} FROM public.broadcast_items WHERE broadcast_id = $1 ORDER BY sort_order ASC`,
    [broadcastId],
  )
  return result.rows
}

export async function loadBroadcast(context: PlatformContext, id: string, workspaceId: string): Promise<Broadcast | null> {
  // Save recovery compares the metadata and playlist from the same snapshot.
  const result = await context.db.query<BroadcastRecordRow>(
    `SELECT ${BROADCAST_WITH_ITEMS} FROM public.broadcasts WHERE workspace_id = $1 AND id = $2 LIMIT 1`,
    [workspaceId, id],
  )
  const row = result.rows[0]
  return row ? mapBroadcast(row, row.items) : null
}

export async function loadPublicBroadcast(context: PlatformContext, field: "id" | "slug", value: string): Promise<PublicBroadcast | null> {
  // The playlist and its cursor must observe the same committed transaction.
  const result = await context.db.query<BroadcastRecordRow & { revision: string }>(
    `SELECT ${BROADCAST_WITH_ITEMS}, COALESCE((
       SELECT revision FROM public.broadcast_revision_counters WHERE broadcast_id = broadcasts.id
     ), 0)::text AS revision FROM public.broadcasts WHERE ${field} = $1 LIMIT 1`,
    [value],
  )
  const row = result.rows[0]
  return row ? { ...mapBroadcast(row, row.items), revision: row.revision } : null
}

