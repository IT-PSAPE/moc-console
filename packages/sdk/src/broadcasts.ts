import type { Broadcast, BroadcastItem, BroadcastKind, PublicBroadcast } from "@moc/types/broadcast/broadcast"
import type { MocTransport } from "./transport"

export type BroadcastDraftItem = {
  uploadId?: string
  captionUploadId?: string | null
  id: string | null
  title: string
  sortOrder: number
  storageBucket: string
  storagePath: string
  publicUrl: string
  mimeType: string
  fileSizeBytes: number
  durationSeconds: number | null
  createdAt: string | null
}

export type BroadcastPlaylistInput = {
  id: string
  workspaceId: string
  expectedUpdatedAt: string
  title: string
  description: string
  kind: BroadcastKind
  items: BroadcastDraftItem[]
}

type BroadcastCreateInput = Omit<BroadcastPlaylistInput, "expectedUpdatedAt"> & { slug: string }
type BroadcastWriteMetadata = Omit<BroadcastPlaylistInput, "items"> | Omit<BroadcastCreateInput, "items">
type PlaylistReference = string
  | { itemId: string; captionUploadId: string | null }
  | { uploadId: string; durationSeconds: number | null; captionUploadId?: string }
type BroadcastWriteOptions = { compactPlaylist?: boolean }

const PLACEHOLDER_UUID = "00000000-0000-0000-0000-000000000000"
// A nonnegative JavaScript number has at most 24 serialized characters
// (17 significant digits and 7 characters of decimal or exponent notation).
const LONGEST_SERIALIZED_DURATION = 0.0000010000000000000002

function writeCommand(input: BroadcastWriteMetadata, playlist: PlaylistReference[]) {
  return { operation: "slug" in input ? "create" : "update", input: { ...input, playlist } }
}

function playlistReference({ id, uploadId, durationSeconds, captionUploadId }: Pick<BroadcastDraftItem, "id" | "uploadId" | "durationSeconds" | "captionUploadId">): PlaylistReference {
  if (id !== null) return captionUploadId === undefined ? id : { itemId: id, captionUploadId }
  if (!uploadId) throw new Error("The uploaded playlist item has no upload reference.")
  return { uploadId, durationSeconds, ...(captionUploadId ? { captionUploadId } : {}) }
}

export function broadcastWriteSize(input: BroadcastWriteMetadata, itemIds: (string | null)[], captionChanges?: (boolean | null | undefined)[]): number {
  const playlist = itemIds.map((id, index) => playlistReference({
    id, uploadId: PLACEHOLDER_UUID, durationSeconds: LONGEST_SERIALIZED_DURATION,
    captionUploadId: captionChanges?.[index] ? PLACEHOLDER_UUID : captionChanges?.[index] === null ? null : undefined,
  }))
  return new TextEncoder().encode(JSON.stringify(writeCommand(input, playlist))).length
}

function writeInput(input: BroadcastCreateInput | BroadcastPlaylistInput, options?: BroadcastWriteOptions) {
  if (!options?.compactPlaylist && !input.items.some((item) => item.captionUploadId !== undefined)) return input
  const { items, ...metadata } = input
  return writeCommand(metadata, items.map(playlistReference)).input
}

export type BroadcastChange = { revision: string; type: "changed" | "deleted" | "reset" }
export type BroadcastSubscription = (change: BroadcastChange) => void

const SOURCE_CLOSED = 2
const RECONNECT_MIN_MS = 5_000
const RECONNECT_MAX_MS = 60_000

export function createBroadcastsClient(transport: MocTransport) {
  function call<T>(operation: string, input?: unknown, workspaceId?: string): Promise<T> {
    return transport.call<T>("broadcasts", operation, input, workspaceId)
  }

  function subscribe(broadcastId: string, onChange: BroadcastSubscription, after?: string): () => void {
    let revision = after
    let source: EventSource | null = null
    let failures = 0
    let retryTimer: ReturnType<typeof setTimeout> | undefined

    function receive(event: MessageEvent<string>) {
      try {
        const value = JSON.parse(event.data) as { revision?: unknown; type?: unknown }
        if (typeof value.revision !== "string" || !/^\d{1,19}$/.test(value.revision)
          || (value.type !== "changed" && value.type !== "deleted" && value.type !== "reset")) return
        revision = value.revision
        onChange({ revision: value.revision, type: value.type })
      } catch {
        // Ignore malformed events and let the next revision or periodic read recover.
      }
    }

    function handleOpen(): void {
      failures = 0
    }

    // The browser reconnects when a stream ends, but gives up for good once a
    // reply is anything but a stream: a full rate limit, a restarting database.
    function handleError(): void {
      if (source?.readyState !== SOURCE_CLOSED) return
      const delay = Math.min(RECONNECT_MAX_MS, RECONNECT_MIN_MS * 2 ** failures)
      failures += 1
      clearTimeout(retryTimer)
      // Spread out, so everyone in one building does not come back in the same second.
      retryTimer = setTimeout(connect, delay * (0.5 + Math.random() / 2))
    }

    function connect(): void {
      const query = revision ? `?after=${encodeURIComponent(revision)}` : ""
      source = new EventSource(transport.url(`/api/public/broadcasts/${encodeURIComponent(broadcastId)}/events${query}`), { withCredentials: true })
      source.addEventListener("changed", receive as EventListener)
      source.addEventListener("deleted", receive as EventListener)
      source.addEventListener("reset", receive as EventListener)
      source.addEventListener("open", handleOpen)
      source.addEventListener("error", handleError)
    }

    connect()
    return () => { clearTimeout(retryTimer); source?.close() }
  }

  return {
    list(workspaceId: string): Promise<Broadcast[]> {
      return call("list", { workspaceId }, workspaceId)
    },
    getById(id: string, workspaceId: string): Promise<Broadcast | null> {
      return call("getById", { id }, workspaceId)
    },
    getPublicBySlug(slug: string): Promise<PublicBroadcast | null> {
      return call("getPublicBySlug", { slug })
    },
    getPublicById(id: string): Promise<PublicBroadcast | null> {
      return call("getPublicById", { id })
    },
    create(input: BroadcastCreateInput, options?: BroadcastWriteOptions): Promise<Broadcast> {
      return call("create", writeInput(input, options), input.workspaceId)
    },
    update(input: BroadcastPlaylistInput, options?: BroadcastWriteOptions): Promise<Broadcast> {
      return call("update", writeInput(input, options), input.workspaceId)
    },
    delete(input: { id: string; workspaceId: string; expectedUpdatedAt: string }): Promise<{ storagePaths: string[]; kind: BroadcastKind; cleanupQueued?: boolean }> {
      return call("delete", input, input.workspaceId)
    },
    subscribe,
  }
}

export type BroadcastsClient = ReturnType<typeof createBroadcastsClient>
export type { Broadcast, BroadcastItem }
