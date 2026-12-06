import { moc } from "@/lib/moc-client"
import { MocApiError } from "@moc/sdk/error"
import { EditableConflictError } from "@/utils/editable-conflict-error"
import type { Broadcast } from "@moc/types/broadcast/broadcast"
import { buildBroadcastUpdateRows } from "./broadcast-mutation-rows"
import { broadcastAttempt } from "./broadcast-attempt"
import { assertBroadcastWriteFits, broadcastMatchesInput, BroadcastPlaylistReviewError, BroadcastSaveUnconfirmedError, saveBroadcast } from "./broadcast-save"
import { removeBroadcastStoragePaths, storagePurpose, uploadBroadcastCaptions, uploadBroadcastFiles } from "./broadcast-upload"
import type { UpdateBroadcastParams, DeleteBroadcastParams, DeleteBroadcastResult, BroadcastPlaylistUpdateItem } from "./broadcast-mutation-types"
export { createBroadcast } from "./create-broadcast"
export { createBroadcastAttempt, discardBroadcastAttempt, type BroadcastMutationAttempt } from "./broadcast-attempt"
export type { CreateBroadcastParams, UpdateBroadcastParams, DeleteBroadcastParams, DeleteBroadcastResult, BroadcastPlaylistUpdateItem } from "./broadcast-mutation-types"
export type { BroadcastUploadStatus, BroadcastUploadFile, BroadcastUploadStatusChange } from "./broadcast-upload"

export async function updateBroadcast(params: UpdateBroadcastParams): Promise<Broadcast> {
  return updateAttempt(params, true)
}

async function updateAttempt(params: UpdateBroadcastParams, canRefreshUploads: boolean): Promise<Broadcast> {
  const attempt = broadcastAttempt(params)
  const captionUploads = attempt.captionUploads ??= []
  const wasSubmitted = Boolean(attempt.input)
  if (!attempt.input || "slug" in attempt.input) {
    const input = {
      id: params.id, workspaceId: params.workspaceId, expectedUpdatedAt: params.expectedUpdatedAt,
      title: params.title, description: params.description, kind: params.kind,
    }
    assertBroadcastWriteFits(input, params.items.map((item) => item.source === "existing" ? item.id : null),
      params.items.map((item) => item.captionFile === null ? null : Boolean(item.captionFile)))
    if (params.kind === "video") await uploadBroadcastCaptions(params.items, params.workspaceId, captionUploads, params.signal)
    const uploads = params.items.filter((item): item is Extract<BroadcastPlaylistUpdateItem, { source: "upload" }> => item.source === "upload")
    const uploaded = await uploadBroadcastFiles({ files: uploads, kind: params.kind, onStatusChange: params.onUploadStatusChange, workspaceId: params.workspaceId, signal: params.signal, cache: attempt.uploads })
    params.signal?.throwIfAborted()
    attempt.input = { ...input, items: buildBroadcastUpdateRows(params, uploaded, captionUploads) }
  }
  const input = attempt.input
  let saved: Broadcast
  try { saved = await saveBroadcast(input, params.signal) }
  catch (error) {
    params.signal?.throwIfAborted()
    if (error instanceof MocApiError && error.code === "upload_unavailable") {
      attempt.input = undefined
      if (!canRefreshUploads) throw error
      attempt.uploads.length = 0
      captionUploads.length = 0
      return updateAttempt(params, false)
    }
    if (error instanceof EditableConflictError) {
      const latest = error.latest as Broadcast
      attempt.input = undefined
      attempt.saved = latest
      const paths = new Set(input.items.filter((item) => item.id === null).map((item) => item.storagePath))
      if (wasSubmitted && latest.items.some((item) => paths.has(item.storagePath))) throw new BroadcastPlaylistReviewError(latest)
      throw error
    }
    // A failed retry without a readable record cannot resolve the original write.
    if (wasSubmitted && !(error instanceof BroadcastSaveUnconfirmedError)) throw new BroadcastSaveUnconfirmedError(error)
    if (error instanceof MocApiError && error.status < 500 && error.status !== 408) attempt.input = undefined
    throw error
  }
  attempt.saved = saved
  if (wasSubmitted) {
    const pendingCaption = params.items.some((item) => item.captionFile && !captionUploads.some(({ file }) => file === item.captionFile))
    const intended = { ...input, title: params.title, description: params.description, items: buildBroadcastUpdateRows(params, attempt.uploads, captionUploads) }
    if (pendingCaption || !broadcastMatchesInput(saved, intended)) {
      attempt.input = undefined
      if (input.items.some((item) => item.id === null)) throw new BroadcastPlaylistReviewError(saved)
      throw new EditableConflictError("The previous save completed. Your newer changes are kept. Review the latest playlist and save again.", saved)
    }
  }
  params.signal?.throwIfAborted()
  const retainedIds = new Set(params.items.filter((item) => item.source === "existing").map((item) => item.id))
  const removedItems = params.currentItems.filter((item) => !retainedIds.has(item.id))
  await removeBroadcastStoragePaths(removedItems.map((item) => item.storagePath), params.kind, params.workspaceId).catch(() => undefined)
  return saved
}

export async function deleteBroadcast(params: DeleteBroadcastParams): Promise<DeleteBroadcastResult> {
  const deleted = await moc.broadcasts.delete(params)
  if (deleted.cleanupQueued) return { storageCleanupError: null }
  try {
    await moc.storage.remove({ purpose: storagePurpose(deleted.kind), workspaceId: params.workspaceId, paths: deleted.storagePaths })
    return { storageCleanupError: null }
  } catch (cleanupError) {
    return { storageCleanupError: cleanupError instanceof Error ? cleanupError : new Error("The uploaded broadcast files could not be removed.") }
  }
}
