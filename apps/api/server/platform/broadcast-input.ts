import type { BroadcastKind } from "@moc/types/broadcast/broadcast"
import type { PlatformContext } from "./context.js"
import { objectInput, stringField, uuidField } from "./input.js"

export type PlaylistInput = {
  id: string | null
  title: string
  sortOrder: number
  storageBucket: string
  storagePath: string
  mimeType: string
  fileSizeBytes: number
  durationSeconds: number | null
  captionsPath?: string | null
  createdAt: string | null
}

export type PlaylistReference = string
  | { itemId: string; captionUploadId: string | null }
  | { uploadId: string; durationSeconds: number | null; captionUploadId?: string }
export type PlaylistDraft = { items: PlaylistInput[] } | { references: PlaylistReference[] }

const kinds: readonly BroadcastKind[] = ["audio", "video"]

export function fail(message: string, status = 400, code = "invalid_input"): never {
  throw Object.assign(new Error(message), { status, code })
}

export function readKind(value: unknown): BroadcastKind {
  if (typeof value !== "string" || !kinds.includes(value as BroadcastKind)) fail("Invalid broadcast kind")
  return value as BroadcastKind
}

export function assertWorkspace(input: Record<string, unknown>, context: PlatformContext): void {
  const workspaceId = input.workspaceId
  if (workspaceId !== undefined && workspaceId !== context.workspaceId) fail("Workspace does not match the authorized workspace", 403, "forbidden")
}

function readDuration(value: unknown): number | null {
  if (value === null) return null
  if (typeof value !== "number" || !Number.isFinite(value) || value < 0) fail("Invalid duration")
  return value
}

function readPlaylistReferences(value: unknown): PlaylistReference[] {
  if (!Array.isArray(value) || value.length === 0) fail("A broadcast needs at least one playlist item")
  return value.map((entry) => {
    if (typeof entry === "string") return uuidField({ id: entry }, "id").toLowerCase()
    if (entry && typeof entry === "object" && "itemId" in entry) {
      const input = objectInput(entry, ["itemId", "captionUploadId"])
      return {
        itemId: uuidField(input, "itemId").toLowerCase(),
        captionUploadId: input.captionUploadId === null ? null : uuidField(input, "captionUploadId").toLowerCase(),
      }
    }
    const input = objectInput(entry, ["uploadId", "durationSeconds", "captionUploadId"])
    return {
      uploadId: uuidField(input, "uploadId").toLowerCase(), durationSeconds: readDuration(input.durationSeconds),
      ...(input.captionUploadId === undefined ? {} : { captionUploadId: uuidField(input, "captionUploadId").toLowerCase() }),
    }
  })
}

function readItems(value: unknown): PlaylistInput[] {
  if (!Array.isArray(value) || value.length === 0) fail("A broadcast needs at least one playlist item")
  return value.map((entry, index) => {
    const input = objectInput(entry, ["id", "title", "sortOrder", "storageBucket", "storagePath", "publicUrl", "mimeType", "fileSizeBytes", "durationSeconds", "createdAt", "captions"])
    const idValue = input.id
    const id = idValue === null || idValue === undefined ? null : uuidField(input, "id")
    const title = stringField(input, "title").trim()
    const sortOrder = input.sortOrder
    const fileSizeBytes = input.fileSizeBytes
    const durationSeconds = readDuration(input.durationSeconds)
    const createdAtValue = input.createdAt
    if (!title) fail("Playlist item title is required")
    if (!Number.isSafeInteger(sortOrder) || sortOrder !== index) fail("Playlist ordering must be contiguous")
    if (!Number.isSafeInteger(fileSizeBytes) || Number(fileSizeBytes) < 0) fail("Invalid file size")
    if (createdAtValue !== null && createdAtValue !== undefined && typeof createdAtValue !== "string") fail("Invalid createdAt")
    if (id === null && createdAtValue !== null && createdAtValue !== undefined) fail("New playlist items cannot set createdAt")
    if (id !== null && typeof createdAtValue !== "string") fail("Existing playlist items require createdAt")
    return {
      id,
      title,
      sortOrder: Number(sortOrder),
      storageBucket: stringField(input, "storageBucket"),
      storagePath: stringField(input, "storagePath"),
      mimeType: stringField(input, "mimeType"),
      fileSizeBytes: Number(fileSizeBytes),
      durationSeconds,
      createdAt: typeof createdAtValue === "string" ? createdAtValue : null,
    }
  })
}

export function readPlaylist(input: Record<string, unknown>): PlaylistDraft {
  if (input.playlist === undefined) return { items: readItems(input.items) }
  if (input.items !== undefined) fail("Supply a single playlist")
  return { references: readPlaylistReferences(input.playlist) }
}

