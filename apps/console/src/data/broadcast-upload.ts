import { moc } from "@/lib/moc-client"
import { probeMediaFile } from "@moc/utils/probe-media-file"
import type { BroadcastKind } from "@moc/types/broadcast/broadcast"
import { BROADCAST_CAPTIONS_MAX_BYTES, BROADCAST_CAPTIONS_MIME_TYPE, BROADCAST_FLAC_FILE_EXTENSION, BROADCAST_FLAC_MIME_ALIAS, BROADCAST_FLAC_MIME_TYPE } from "@moc/types/broadcast/broadcast-constants"
import { matchesAccept } from "@moc/utils/file-constraints"
import { isWebVtt } from "@moc/utils/is-webvtt"
import { getErrorMessage } from "@moc/utils/get-error-message"

export type BroadcastUploadStatus = "queued" | "uploading" | "complete" | "error"
export type BroadcastUploadFile = { clientId: string; file: File; captionFile?: File | null }
export type BroadcastUploadStatusChange = (clientId: string, status: BroadcastUploadStatus, error?: string) => void
export type UploadedBroadcastItem = {
  uploadId: string
  clientId: string
  durationSeconds: number | null
  file: File
  publicUrl: string
  storagePath: string
  storageBucket: string
}

export type UploadedBroadcastCaption = { file: File; uploadId: string; storagePath: string }

export function storagePurpose(kind: BroadcastKind): "broadcast-audio" | "broadcast-video" {
  return kind === "audio" ? "broadcast-audio" : "broadcast-video"
}

async function requireDecodableFile(file: File, kind: BroadcastKind): Promise<number | null> {
  const { durationSeconds, isDecodable } = await probeMediaFile(file, kind)
  if (!isDecodable) throw new Error(`"${file.name}" is not a playable ${kind} file and was not uploaded.`)
  return durationSeconds
}

function getStorageFile(file: File, kind: BroadcastKind): File {
  if (kind !== "audio") return file
  const hasGenericType = !file.type || file.type === "application/octet-stream"
  if (file.type === BROADCAST_FLAC_MIME_ALIAS || (hasGenericType && matchesAccept(file, BROADCAST_FLAC_FILE_EXTENSION))) {
    return new File([file], file.name, { type: BROADCAST_FLAC_MIME_TYPE, lastModified: file.lastModified })
  }
  return file
}

export async function removeBroadcastStoragePaths(paths: string[], kind: BroadcastKind, workspaceId: string): Promise<void> {
  if (paths.length === 0) return
  await moc.storage.remove({ purpose: storagePurpose(kind), workspaceId, paths })
}

export async function uploadBroadcastCaptions(items: { captionFile?: File | null }[], workspaceId: string, cache: UploadedBroadcastCaption[], signal?: AbortSignal): Promise<void> {
  for (const { captionFile } of items) {
    signal?.throwIfAborted()
    if (!captionFile || cache.some(({ file }) => file === captionFile)) continue
    if (captionFile.size > BROADCAST_CAPTIONS_MAX_BYTES) throw new Error("Choose a WebVTT caption file up to 1 MB.")
    if (!/\.vtt$/i.test(captionFile.name) || !isWebVtt(new Uint8Array(await captionFile.arrayBuffer()))) {
      throw new Error("Choose a valid WebVTT (.vtt) caption file.")
    }
    const file = captionFile.type === BROADCAST_CAPTIONS_MIME_TYPE ? captionFile : new File([captionFile], captionFile.name, { type: BROADCAST_CAPTIONS_MIME_TYPE })
    const result = await moc.storage.upload({ purpose: "broadcast-captions", workspaceId, file, signal })
    signal?.throwIfAborted()
    cache.push({ file: captionFile, uploadId: result.uploadId, storagePath: result.path })
  }
}

export async function uploadBroadcastFiles(params: { files: BroadcastUploadFile[]; kind: BroadcastKind; onStatusChange?: BroadcastUploadStatusChange; workspaceId: string; signal?: AbortSignal; cache?: UploadedBroadcastItem[] }): Promise<UploadedBroadcastItem[]> {
  const uploadedItems: UploadedBroadcastItem[] = []
  try {
    for (const upload of params.files) {
      params.signal?.throwIfAborted()
      const cached = params.cache?.find((item) => item.clientId === upload.clientId && item.file === upload.file)
      if (cached) {
        uploadedItems.push(cached)
        params.onStatusChange?.(upload.clientId, "complete")
        continue
      }
      params.onStatusChange?.(upload.clientId, "uploading")
      let durationSeconds: number | null
      try {
        durationSeconds = await requireDecodableFile(upload.file, params.kind)
        params.signal?.throwIfAborted()
      } catch (error) {
        if (!params.signal?.aborted) params.onStatusChange?.(upload.clientId, "error", getErrorMessage(error, "This file is not playable."))
        throw error
      }
      let result: Awaited<ReturnType<typeof moc.storage.upload>>
      try {
        result = await moc.storage.upload({ purpose: storagePurpose(params.kind), workspaceId: params.workspaceId, file: getStorageFile(upload.file, params.kind), signal: params.signal })
        params.signal?.throwIfAborted()
      } catch (error) {
        if (!params.signal?.aborted) params.onStatusChange?.(upload.clientId, "error", getErrorMessage(error, "The file could not be uploaded."))
        throw error
      }
      const item = { uploadId: result.uploadId, clientId: upload.clientId, durationSeconds, file: upload.file, publicUrl: result.url, storagePath: result.path, storageBucket: result.bucket }
      uploadedItems.push(item)
      params.cache?.push(item)
      params.onStatusChange?.(upload.clientId, "complete")
    }
    return uploadedItems
  } catch (error) {
    if (!params.signal?.aborted && !params.cache) await removeBroadcastStoragePaths(uploadedItems.map((item) => item.storagePath), params.kind, params.workspaceId).catch(() => undefined)
    throw error
  }
}
