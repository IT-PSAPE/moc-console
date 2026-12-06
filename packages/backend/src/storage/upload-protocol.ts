import { DAILY_QUOTE_IMAGE_MAX_SIZE_BYTES, DAILY_QUOTE_IMAGE_TYPES } from "@moc/types/daily-quotes"
import { BROADCAST_CAPTIONS_MAX_BYTES, BROADCAST_CAPTIONS_MIME_TYPE, BROADCAST_MAX_FILE_BYTES, MOC_STORAGE_MAX_FILE_BYTES, BROADCAST_FLAC_MIME_ALIAS, BROADCAST_FLAC_MIME_TYPE } from "@moc/types/broadcast/broadcast-constants"

export const MAX_CHUNK_SIZE = 4 * 1024 * 1024
export const ASSEMBLY_PART_SIZE = 8 * 1024 * 1024
export const MAX_VIDEO_SIZE = BROADCAST_MAX_FILE_BYTES.video
export const MAX_AUDIO_SIZE = BROADCAST_MAX_FILE_BYTES.audio

export type StorageBucket = "avatars" | "media" | "broadcast-media"
export type UploadPurpose = "avatar" | "stream-thumbnail" | "quote-image" | "broadcast-audio" | "broadcast-video" | "broadcast-captions"

export type UploadChunk = { index: number; start: number; endExclusive: number }

export type UploadPolicy =
  | { ok: true; bucket: StorageBucket; maxSize: number; allowedTypes: readonly string[] }
  | { ok: false; reason: string }

const POLICIES: Record<UploadPurpose, Omit<Extract<UploadPolicy, { ok: true }>, "ok">> = {
  avatar: { bucket: "avatars", maxSize: MOC_STORAGE_MAX_FILE_BYTES, allowedTypes: ["image/jpeg", "image/png", "image/webp"] },
  "stream-thumbnail": { bucket: "media", maxSize: 10 * 1024 * 1024, allowedTypes: ["image/jpeg", "image/png"] },
  "quote-image": { bucket: "media", maxSize: DAILY_QUOTE_IMAGE_MAX_SIZE_BYTES, allowedTypes: DAILY_QUOTE_IMAGE_TYPES },
  "broadcast-audio": { bucket: "broadcast-media", maxSize: MAX_AUDIO_SIZE, allowedTypes: ["audio/mpeg", "audio/mp4", "audio/aac", "audio/ogg", "audio/wav", "audio/webm", BROADCAST_FLAC_MIME_TYPE, BROADCAST_FLAC_MIME_ALIAS] },
  "broadcast-video": { bucket: "broadcast-media", maxSize: MAX_VIDEO_SIZE, allowedTypes: ["video/mp4", "video/webm", "video/quicktime"] },
  "broadcast-captions": { bucket: "broadcast-media", maxSize: BROADCAST_CAPTIONS_MAX_BYTES, allowedTypes: [BROADCAST_CAPTIONS_MIME_TYPE] },
}

const BUCKETS = new Set<StorageBucket>(["avatars", "media", "broadcast-media"])

export function getUploadPolicy(purpose: string, size: number): UploadPolicy {
  if (!Number.isSafeInteger(size) || size <= 0) return { ok: false, reason: "Upload size must be a positive safe integer" }
  if (!Object.hasOwn(POLICIES, purpose)) return { ok: false, reason: "Unsupported upload purpose" }
  const policy = POLICIES[purpose as UploadPurpose]
  if (size > policy.maxSize) return { ok: false, reason: "Upload exceeds the allowed size" }
  return { ok: true, ...policy }
}

export function planChunks(size: number, chunkSize = MAX_CHUNK_SIZE): UploadChunk[] {
  if (!Number.isSafeInteger(size) || size <= 0) throw new RangeError("Upload size must be a positive safe integer")
  if (!Number.isSafeInteger(chunkSize) || chunkSize <= 0 || chunkSize > MAX_CHUNK_SIZE) {
    throw new RangeError(`Chunk size must be between 1 and ${MAX_CHUNK_SIZE} bytes`)
  }
  const chunks: UploadChunk[] = []
  for (let start = 0, index = 0; start < size; index += 1) {
    const endExclusive = Math.min(start + chunkSize, size)
    chunks.push({ index, start, endExclusive })
    start = endExclusive
  }
  return chunks
}

export function makeUploadUrl(bucket: string, path: string): string {
  if (!BUCKETS.has(bucket as StorageBucket)) throw new TypeError("Unsupported storage bucket")
  if (!path || path.startsWith("/") || path.includes("\\") || path.split("/").some((part) => part === ".." || part === ".")) {
    throw new TypeError("Invalid storage object path")
  }
  return `/api/storage/${bucket}/${path.split("/").map(encodeURIComponent).join("/")}`
}

export type ByteRange = { start: number; end: number }

/** Returns null for no Range header; malformed and unsatisfiable ranges are marked for HTTP 416. */
export function parseSingleByteRange(header: string | null, size: number): ByteRange | { unsatisfiable: true } | null {
  if (header === null) return null
  if (!Number.isSafeInteger(size) || size < 0 || !/^bytes=\d*-\d*$/.test(header.trim())) return { unsatisfiable: true }
  const range = header.trim().slice(6)
  const [rawStart, rawEnd] = range.split("-")
  if (rawStart === "" && rawEnd === "") return { unsatisfiable: true }
  if (size === 0) return { unsatisfiable: true }
  if (rawStart === "") {
    const suffix = Number(rawEnd)
    if (!Number.isSafeInteger(suffix) || suffix <= 0) return { unsatisfiable: true }
    return { start: Math.max(0, size - suffix), end: size - 1 }
  }
  const start = Number(rawStart)
  const end = rawEnd === "" ? size - 1 : Number(rawEnd)
  if (!Number.isSafeInteger(start) || !Number.isSafeInteger(end) || start < 0 || end < start || start >= size) {
    return { unsatisfiable: true }
  }
  return { start, end: Math.min(end, size - 1) }
}
