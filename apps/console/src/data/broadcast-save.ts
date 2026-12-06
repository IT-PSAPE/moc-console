import { MocApiError } from "@moc/sdk"
import { broadcastWriteSize } from "@moc/sdk/broadcasts"
import type { Broadcast } from "@moc/types/broadcast/broadcast"
import { MAX_BROADCAST_COMMAND_BYTES } from "@moc/types/broadcast/broadcast-constants"
import { moc } from "@/lib/moc-client"
import { EditableConflictError } from "@/utils/editable-conflict-error"
import type { BroadcastMutationAttempt } from "./broadcast-attempt"

type BroadcastSaveInput = NonNullable<BroadcastMutationAttempt["input"]>

export class BroadcastSaveUnconfirmedError extends Error {
  constructor(cause: unknown) {
    super("The save could not be confirmed. Retry to confirm the saved broadcast.", { cause })
    this.name = "BroadcastSaveUnconfirmedError"
  }
}

export class BroadcastWriteSizeError extends Error {
  constructor() {
    super("This playlist is too large to save. Remove some tracks or shorten the description and try again.")
    this.name = "BroadcastWriteSizeError"
  }
}

export class BroadcastPlaylistReviewError extends EditableConflictError<Broadcast> {
  constructor(latest: Broadcast) {
    super("Files from the previous save are in the playlist. Review the current play order before making more changes.", latest)
    this.name = "BroadcastPlaylistReviewError"
  }

  get feedback(): { title: string } { return { title: "Review the saved playlist" } }
}

export function assertBroadcastWriteFits(...args: Parameters<typeof broadcastWriteSize>): void {
  if (broadcastWriteSize(...args) > MAX_BROADCAST_COMMAND_BYTES) {
    throw new BroadcastWriteSizeError()
  }
}

export function broadcastMatchesInput(broadcast: Broadcast | null, input: BroadcastSaveInput): broadcast is Broadcast {
  return broadcast !== null
    && broadcast.id === input.id
    && broadcast.workspaceId === input.workspaceId
    && broadcast.kind === input.kind
    && broadcast.title === input.title.trim()
    && broadcast.description === input.description.trim()
    && (!("slug" in input) || broadcast.slug === input.slug)
    && broadcast.items.length === input.items.length
    && input.items.every((item, index) => {
      const saved = broadcast.items[index]
      return saved.sortOrder === item.sortOrder
        && saved.storageBucket === item.storageBucket
        && saved.storagePath === item.storagePath
        && saved.title === item.title.trim()
        && saved.mimeType === item.mimeType
        && saved.fileSizeBytes === item.fileSizeBytes
        && saved.durationSeconds === item.durationSeconds
        && (saved.captions?.storagePath ?? null) === (item.captionsPath ?? null)
        && (item.id === null || (saved.id === item.id && saved.createdAt === item.createdAt))
    })
}

export async function saveBroadcast(input: BroadcastSaveInput, signal?: AbortSignal): Promise<Broadcast> {
  signal?.throwIfAborted()
  try {
    const options = { compactPlaylist: true }
    const saved = "slug" in input ? await moc.broadcasts.create(input, options) : await moc.broadcasts.update(input, options)
    if (saved) return saved
    throw new Error("The API returned an empty save response")
  } catch (error) {
    signal?.throwIfAborted()
    const conflict = error instanceof MocApiError && error.status === 409 && error.code !== "creation_removed" && error.code !== "upload_unavailable"
    if (error instanceof MocApiError && error.status >= 400 && error.status < 500 && error.status !== 408 && !conflict) {
      throw error
    }
    const current = await moc.broadcasts.getById(input.id, input.workspaceId).catch(() => null)
    signal?.throwIfAborted()
    if (broadcastMatchesInput(current, input)) return current
    if (conflict) {
      if (current && !("slug" in input)) throw new EditableConflictError("This broadcast changed elsewhere. The latest playlist is loaded and your changes are kept. Review them and save again.", current)
      throw error
    }
    // An unsuccessful read cannot establish whether the write has committed.
    throw new BroadcastSaveUnconfirmedError(error)
  }
}
