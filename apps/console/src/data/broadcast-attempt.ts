import { randomId } from "@moc/utils/random-id"
import type { Broadcast } from "@moc/types/broadcast/broadcast"
import type { BroadcastPlaylistInput } from "@moc/sdk/broadcasts"
import { moc } from "@/lib/moc-client"
import type { BroadcastMutationRow } from "./broadcast-mutation-rows"
import { storagePurpose, type UploadedBroadcastCaption, type UploadedBroadcastItem } from "./broadcast-upload"

type BroadcastCreateInput = Omit<Parameters<typeof moc.broadcasts.create>[0], "items"> & { items: BroadcastMutationRow[] }
type BroadcastUpdateInput = Omit<BroadcastPlaylistInput, "items"> & { items: BroadcastMutationRow[] }
export type BroadcastMutationAttempt = {
  id: string
  uploads: UploadedBroadcastItem[]
  captionUploads?: UploadedBroadcastCaption[]
  slug?: string
  input?: BroadcastCreateInput | BroadcastUpdateInput
  saved?: Broadcast
  scope?: { workspaceId: string; kind: Broadcast["kind"]; id?: string }
}

const implicitAttempts = new WeakMap<object, BroadcastMutationAttempt>()

export function createBroadcastAttempt(): BroadcastMutationAttempt {
  return { id: randomId(), uploads: [] }
}

export function broadcastAttempt(params: { attempt?: BroadcastMutationAttempt; workspaceId: string; kind: Broadcast["kind"]; id?: string }): BroadcastMutationAttempt {
  const attempt = params.attempt ?? implicitAttempts.get(params) ?? createBroadcastAttempt()
  const scope = attempt.scope
  if (scope && (scope.workspaceId !== params.workspaceId || scope.id !== params.id || (scope.id !== undefined && scope.kind !== params.kind))) {
    throw new Error("This upload attempt belongs to another broadcast. Reopen the form to continue.")
  }
  attempt.scope ??= { workspaceId: params.workspaceId, kind: params.kind, id: params.id }
  implicitAttempts.set(params, attempt)
  return attempt
}

export async function discardBroadcastAttempt(attempt: BroadcastMutationAttempt, { workspaceId, kind }: { workspaceId: string; kind: Broadcast["kind"] }): Promise<void> {
  workspaceId = attempt.scope?.workspaceId ?? workspaceId
  kind = attempt.scope?.kind ?? kind
  const retained = new Set(attempt.saved?.items.map((item) => item.storagePath))
  const retainedCaptions = new Set(attempt.saved?.items.flatMap((item) => item.captions ? [item.captions.storagePath] : []))
  if (attempt.input && !("slug" in attempt.input)) {
    // Submitted files may still be attached by the write. Expired, unattached objects are cleaned up by storage.
    for (const item of attempt.input.items) {
      retained.add(item.storagePath)
      if (item.captionsPath) retainedCaptions.add(item.captionsPath)
    }
  }
  const paths = attempt.uploads.map((upload) => upload.storagePath).filter((path) => !retained.has(path))
  const captions = attempt.captionUploads?.filter((upload) => !retainedCaptions.has(upload.storagePath)) ?? []
  attempt.uploads.length = 0
  attempt.captionUploads = undefined
  attempt.input = undefined
  await Promise.all([
    ...paths.map((path) => moc.storage.remove({ purpose: storagePurpose(kind), workspaceId, paths: [path] }).catch(() => undefined)),
    ...captions.map(({ storagePath }) => moc.storage.remove({ purpose: "broadcast-captions", workspaceId, paths: [storagePath] }).catch(() => undefined)),
  ])
}
