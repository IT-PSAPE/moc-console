import type { BroadcastKind } from "@moc/types/broadcast/broadcast"
import { BROADCAST_CAPTIONS_MIME_TYPE, BROADCAST_MEDIA_BUCKET } from "@moc/types/broadcast/broadcast-constants"
import type { PlatformContext } from "./context.js"
import { fail, type PlaylistDraft, type PlaylistInput, type PlaylistReference } from "./broadcast-input.js"
import { publicUrl, isoTimestamp, type ItemRow } from "./broadcast-records.js"

type StoredMedia = { object_path: string; content_type: string; byte_size: string | number }
type CompletedUpload = StoredMedia & { upload_id: string; file_name: string; purpose: string }

function mediaPurpose(kind: BroadcastKind): string {
  return kind === "audio" ? "broadcast-audio" : "broadcast-video"
}

function uploadUnavailable(): never {
  return fail("Uploaded media could not be verified for this workspace", 409, "upload_unavailable")
}

async function validateNewItems(items: PlaylistInput[], kind: BroadcastKind, context: PlatformContext): Promise<void> {
  if (!items.length) return
  if (items.some((item) => item.storageBucket !== "broadcast-media")) fail("Invalid broadcast media bucket")
  if (items.some((item) => !item.mimeType.startsWith(`${kind}/`))) fail("Media type does not match the broadcast kind")
  // Removal locks the same objects in this order before checking their references.
  const stored = await context.db.query<StoredMedia>(
    `SELECT object_path, content_type, byte_size FROM moc_private.storage_objects
     WHERE bucket = 'broadcast-media' AND object_path = ANY($1::text[]) AND owner_user_id = $2 AND workspace_id = $3 AND purpose = $4
     ORDER BY object_path COLLATE "C" FOR KEY SHARE`,
    [items.map((item) => item.storagePath), context.userId, context.workspaceId, mediaPurpose(kind)],
  )
  const objectsByPath = new Map(stored.rows.map((object) => [object.object_path, object]))
  for (const item of items) {
    const object = objectsByPath.get(item.storagePath)
    if (!object || object.content_type !== item.mimeType || Number(object.byte_size) !== item.fileSizeBytes) {
      uploadUnavailable()
    }
  }
}

function sameItem(current: ItemRow, next: PlaylistInput): boolean {
  return current.id === next.id
    && current.title === next.title
    && current.storage_bucket === next.storageBucket
    && current.storage_path === next.storagePath
    && current.mime_type === next.mimeType
    && Number(current.file_size_bytes) === next.fileSizeBytes
    && (current.duration_seconds === null ? null : Number(current.duration_seconds)) === next.durationSeconds
    && next.createdAt !== null
    && isoTimestamp(current.created_at) === isoTimestamp(next.createdAt)
}

async function validateItems(context: PlatformContext, kind: BroadcastKind, items: PlaylistInput[], currentItems: ItemRow[]): Promise<void> {
  const currentById = new Map(currentItems.map((item) => [item.id, item]))
  const newItems: PlaylistInput[] = []
  for (const item of items) {
    if (item.id === null) {
      newItems.push(item)
    } else {
      const current = currentById.get(item.id)
      if (!current || !sameItem(current, item)) fail("Existing playlist items cannot be changed", 409, "conflict")
      currentById.delete(item.id)
      item.captionsPath = current.captions_path
    }
  }
  await validateNewItems(newItems, kind, context)
}

async function loadCompletedUploads(context: PlatformContext, kind: BroadcastKind, references: PlaylistReference[]): Promise<Map<string, CompletedUpload>> {
  const mediaIds = references.flatMap((reference) => typeof reference !== "string" && "uploadId" in reference ? [reference.uploadId] : [])
  const captionIds = references.flatMap((reference) => typeof reference !== "string" && reference.captionUploadId ? [reference.captionUploadId] : [])
  if (captionIds.length && kind !== "video") fail("Captions can only be attached to video items")
  if (mediaIds.length + captionIds.length === 0) return new Map()
  const stored = await context.db.query<CompletedUpload>(
    `SELECT object.upload_id, object.object_path, object.content_type, object.byte_size, upload.file_name, object.purpose
     FROM moc_private.storage_objects object JOIN moc_private.storage_uploads upload ON upload.id = object.upload_id
     WHERE object.bucket = 'broadcast-media' AND object.owner_user_id = $2 AND object.workspace_id = $3
       AND ((object.upload_id = ANY($1::uuid[]) AND object.purpose = $4)
         OR (object.upload_id = ANY($5::uuid[]) AND object.purpose = 'broadcast-captions'))
       AND upload.status = 'complete'
     ORDER BY object.object_path COLLATE "C" FOR KEY SHARE OF object`,
    [mediaIds, context.userId, context.workspaceId, mediaPurpose(kind), captionIds],
  )
  return new Map(stored.rows.map((upload) => [upload.upload_id, upload]))
}

function resolveCaption(id: string | null, uploads: Map<string, CompletedUpload>): string | null {
  if (id === null) return null
  const upload = uploads.get(id)
  if (!upload || upload.purpose !== "broadcast-captions" || upload.content_type !== BROADCAST_CAPTIONS_MIME_TYPE) uploadUnavailable()
  return upload.object_path
}

export async function resolvePlaylist(context: PlatformContext, kind: BroadcastKind, draft: PlaylistDraft, currentItems: ItemRow[] = []): Promise<PlaylistInput[]> {
  if ("items" in draft) {
    await validateItems(context, kind, draft.items, currentItems)
    return draft.items
  }
  const { references } = draft
  const currentById = new Map(currentItems.map((item) => [item.id, item]))
  const uploads = await loadCompletedUploads(context, kind, references)
  return references.map((reference, sortOrder) => {
    if (typeof reference === "string" || "itemId" in reference) {
      const current = currentById.get(typeof reference === "string" ? reference : reference.itemId)
      if (!current) fail("Existing playlist items must belong to this broadcast and appear once", 409, "conflict")
      currentById.delete(current.id)
      return {
        id: current.id, title: current.title, storageBucket: current.storage_bucket, storagePath: current.storage_path,
        mimeType: current.mime_type, fileSizeBytes: Number(current.file_size_bytes),
        durationSeconds: current.duration_seconds === null ? null : Number(current.duration_seconds),
        captionsPath: typeof reference === "string" ? current.captions_path : resolveCaption(reference.captionUploadId, uploads),
        createdAt: isoTimestamp(current.created_at), sortOrder,
      }
    }
    const upload = uploads.get(reference.uploadId)
    if (!upload || !upload.content_type.startsWith(`${kind}/`)) uploadUnavailable()
    return {
      id: null, title: upload.file_name, storageBucket: BROADCAST_MEDIA_BUCKET, storagePath: upload.object_path,
      mimeType: upload.content_type, fileSizeBytes: Number(upload.byte_size),
      captionsPath: resolveCaption(reference.captionUploadId ?? null, uploads),
      durationSeconds: reference.durationSeconds, createdAt: null, sortOrder,
    }
  })
}

export async function insertItems(context: PlatformContext, broadcastId: string, items: PlaylistInput[]): Promise<void> {
  const rows = items.map((item) => ({
    title: item.title, sort_order: item.sortOrder, storage_bucket: item.storageBucket,
    storage_path: item.storagePath, public_url: publicUrl(item.storageBucket, item.storagePath), mime_type: item.mimeType,
    file_size_bytes: item.fileSizeBytes, duration_seconds: item.durationSeconds,
    captions_path: item.captionsPath ?? null,
  }))
  await context.db.query(
    `INSERT INTO public.broadcast_items (broadcast_id, title, sort_order, storage_bucket, storage_path, public_url, mime_type, file_size_bytes, duration_seconds, captions_path)
     SELECT $1, title, sort_order, storage_bucket, storage_path, public_url, mime_type, file_size_bytes, duration_seconds, captions_path
     FROM jsonb_to_recordset($2::jsonb) AS item(
       title text, sort_order integer, storage_bucket text, storage_path text, public_url text,
       mime_type text, file_size_bytes bigint, duration_seconds numeric, captions_path text
     )`,
    [broadcastId, JSON.stringify(rows)],
  )
}

export async function reconcileItems(context: PlatformContext, broadcastId: string, currentItems: ItemRow[], items: PlaylistInput[]): Promise<void> {
  const incomingById = new Map(items.map((item) => [item.id, item]))
  const removedIds: string[] = []
  const updates: { id: string; sort_order: number; captions_path: string | null }[] = []
  for (const current of currentItems) {
    const next = incomingById.get(current.id)
    if (!next) {
      removedIds.push(current.id)
      continue
    }
    const captionsPath = next.captionsPath ?? null
    if (current.sort_order !== next.sortOrder || (current.captions_path ?? null) !== captionsPath) {
      updates.push({ id: current.id, sort_order: next.sortOrder, captions_path: captionsPath })
    }
  }

  if (removedIds.length) {
    await context.db.query("DELETE FROM public.broadcast_items WHERE broadcast_id=$1 AND id=ANY($2::uuid[])", [broadcastId, removedIds])
  }
  if (updates.length) {
    // The order constraint checks the final positions at the end of the statement.
    await context.db.query(
      `UPDATE public.broadcast_items item SET sort_order=incoming.sort_order, captions_path=incoming.captions_path
       FROM jsonb_to_recordset($2::jsonb) AS incoming(id uuid, sort_order integer, captions_path text)
       WHERE item.broadcast_id=$1 AND item.id=incoming.id`,
      [broadcastId, JSON.stringify(updates)],
    )
  }
  const additions = items.filter((item) => item.id === null)
  if (additions.length) await insertItems(context, broadcastId, additions)
}

export function conflict(message: string): never {
  return fail(message, 409, "conflict")
}

