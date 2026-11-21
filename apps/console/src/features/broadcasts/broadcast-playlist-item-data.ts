import { formatFileSize } from "@moc/utils/file-constraints"
import type { BroadcastUploadFile } from "@/data/mutate-broadcasts"
import type { BroadcastEditorItem } from "./broadcast-editor-types"

const uploadStatusLabels = { complete: "Uploaded", error: "Upload failed", queued: "Ready to upload", uploading: "Uploading…" } as const

export function getBroadcastPlaylistItemTitle(item: BroadcastEditorItem): string {
  return item.source === "existing" ? item.item.title : item.file.name
}

export function getBroadcastPlaylistItemSize(item: BroadcastEditorItem): string {
  return formatFileSize(item.source === "existing" ? item.item.fileSizeBytes : item.file.size)
}

export function getBroadcastPlaylistItemStatus(item: BroadcastEditorItem): string | null {
  if (item.source === "existing") return null
  return item.error ?? uploadStatusLabels[item.status]
}

export function getBroadcastPlaylistCaptions(item: BroadcastEditorItem): string | undefined {
  if (item.source === "upload") return item.captionFile?.name
  return item.item.captions ? "Captions attached" : undefined
}

export function getBroadcastUploads(items: BroadcastEditorItem[]): BroadcastUploadFile[] {
  return items.flatMap((item) => item.source === "upload"
    ? [{ clientId: item.key, file: item.file, ...(item.captionFile !== undefined ? { captionFile: item.captionFile } : {}) }]
    : [])
}
