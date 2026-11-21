import type { UploadedBroadcastCaption, UploadedBroadcastItem } from "./broadcast-upload"
import type { BroadcastItem } from "@moc/types/broadcast/broadcast"
import { BROADCAST_MEDIA_BUCKET } from "@moc/types/broadcast/broadcast-constants"
import type { UpdateBroadcastParams } from "./broadcast-mutation-types"

export type BroadcastMutationItem = {
  uploadId?: string
  captionUploadId?: string | null
  captionsPath?: string | null
  captions?: BroadcastItem["captions"]
  createdAt?: string
  durationSeconds: number | null
  fileSizeBytes: number
  id?: string
  mimeType: string
  publicUrl: string
  storageBucket: string
  storagePath: string
  title: string
}

export type BroadcastMutationRow = {
  uploadId?: string
  captionUploadId?: string | null
  captionsPath?: string | null
  createdAt: string | null
  durationSeconds: number | null
  fileSizeBytes: number
  id: string | null
  mimeType: string
  publicUrl: string
  sortOrder: number
  storageBucket: string
  storagePath: string
  title: string
}

export function buildBroadcastMutationRows(items: BroadcastMutationItem[]): BroadcastMutationRow[] {
  return items.map((item, index) => ({
    ...(item.uploadId ? { uploadId: item.uploadId } : {}),
    ...(item.captionUploadId !== undefined ? { captionUploadId: item.captionUploadId } : {}),
    ...(item.captionsPath !== undefined || item.captions ? { captionsPath: item.captionsPath ?? item.captions?.storagePath ?? null } : {}),
    createdAt: item.createdAt ?? null,
    durationSeconds: item.durationSeconds,
    fileSizeBytes: item.fileSizeBytes,
    id: item.id ?? null,
    mimeType: item.mimeType,
    publicUrl: item.publicUrl,
    sortOrder: index,
    storageBucket: item.storageBucket,
    storagePath: item.storagePath,
    title: item.title,
  }))
}

export function toBroadcastMutationItem(item: UploadedBroadcastItem, caption?: UploadedBroadcastCaption): BroadcastMutationItem {
  return {
    uploadId: item.uploadId,
    ...(caption ? { captionUploadId: caption.uploadId, captionsPath: caption.storagePath } : {}),
    title: item.file.name,
    storageBucket: item.storageBucket || BROADCAST_MEDIA_BUCKET,
    storagePath: item.storagePath,
    publicUrl: item.publicUrl,
    mimeType: item.file.type || "application/octet-stream",
    fileSizeBytes: item.file.size,
    durationSeconds: item.durationSeconds,
  }
}

function applyCaptionEdit(item: BroadcastItem, file: File | null | undefined, caption: UploadedBroadcastCaption | undefined): BroadcastMutationItem {
  if (caption && item.captions?.storagePath !== caption.storagePath) {
    return { ...item, captionUploadId: caption.uploadId, captionsPath: caption.storagePath }
  }
  if (file === null && item.captions) return { ...item, captions: undefined, captionUploadId: null, captionsPath: null }
  return item
}

export function buildBroadcastUpdateRows(params: UpdateBroadcastParams, uploadedItems: UploadedBroadcastItem[], captions: UploadedBroadcastCaption[] = []): BroadcastMutationRow[] {
  const uploadedByClientId = new Map(uploadedItems.map((item) => [item.clientId, item]))
  const retainedIds = new Set(params.items.filter((item) => item.source === "existing").map((item) => item.id))
  const retainedPaths = new Set(params.currentItems.filter((item) => retainedIds.has(item.id)).map((item) => item.storagePath))
  const currentById = new Map(params.currentItems.map((item) => [item.id, item]))
  const currentByPath = new Map(params.currentItems.map((item) => [item.storagePath, item]))
  const captionsByFile = new Map(captions.map((caption) => [caption.file, caption]))
  // The latest record may already contain a media path from an append with a lost response.
  const reconciledEdits = new Map<string, File | null>()
  for (const item of params.items) {
    if (item.source !== "upload" || item.captionFile === undefined) continue
    const uploaded = uploadedByClientId.get(item.clientId)
    const existing = uploaded?.file === item.file ? currentByPath.get(uploaded.storagePath) : undefined
    if (existing) reconciledEdits.set(existing.id, item.captionFile)
  }
  const items = params.items.flatMap((item) => {
    if (item.source === "upload") {
      const uploaded = uploadedByClientId.get(item.clientId)
      if (!uploaded || uploaded.file !== item.file || retainedPaths.has(uploaded.storagePath)) return []
      const existing = currentByPath.get(uploaded.storagePath)
      const caption = item.captionFile ? captionsByFile.get(item.captionFile) : undefined
      return [existing ? applyCaptionEdit(existing, item.captionFile, caption) : toBroadcastMutationItem(uploaded, caption)]
    }
    const existing = currentById.get(item.id)
    if (!existing) return []
    const file = item.captionFile === undefined ? reconciledEdits.get(item.id) : item.captionFile
    return [applyCaptionEdit(existing, file, file ? captionsByFile.get(file) : undefined)]
  })
  return buildBroadcastMutationRows(items)
}
