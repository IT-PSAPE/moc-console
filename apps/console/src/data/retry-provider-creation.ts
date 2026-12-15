import type { Stream } from "@moc/types/streams/stream"
import type { ZoomMeeting } from "@moc/types/streams/zoom"
import { moc } from "@/lib/moc-client"
import { createStream } from "./create-youtube-stream"
import { createZoomMeeting } from "./mutate-zoom"
import { acknowledgeProviderCreateAttempt, type ProviderCreateAttempt } from "./provider-create-attempt"
import { youtubeCreateParamsFromDraft, zoomCreateParamsFromDraft } from "./provider-create-draft"

export type ProviderCreationRetryResult =
  | { provider: "youtube"; stream: Stream; warning: string | null }
  | { provider: "zoom"; meeting: ZoomMeeting; warning: string | null }

const NO_SAVED_DETAILS = "This creation has no saved details to retry."

/** Saved creations that are not finished, newest first. Any member who can create sees them. */
export function fetchPendingProviderCreations(workspaceId: string): Promise<ProviderCreateAttempt[]> {
  return moc.streams.listProviderCreateAttempts(workspaceId)
}

/** Closes a finished creation. Best effort: the record is already saved. */
async function closeFinishedCreation(attempt: ProviderCreateAttempt): Promise<void> {
  if (attempt.stage === "complete" || attempt.stage === "reviewed") await acknowledgeProviderCreateAttempt(attempt).catch(() => undefined)
}

/** Finishes a saved creation from its saved form values, whoever started it. */
export async function retryProviderCreation(attempt: ProviderCreateAttempt): Promise<ProviderCreationRetryResult> {
  if (!attempt.workspaceId) throw new Error(NO_SAVED_DETAILS)
  // The create flow records progress on this object; keep the list's copy untouched.
  const working: ProviderCreateAttempt = { ...attempt, remoteIds: { ...attempt.remoteIds } }
  const notifyDestinations = attempt.notifyDestinations ?? undefined
  if (attempt.provider === "youtube") {
    const params = youtubeCreateParamsFromDraft(attempt.draft)
    if (!params) throw new Error(NO_SAVED_DETAILS)
    const result = await createStream({ ...params, thumbnail: null, createAttempt: working, notifyDestinations }, attempt.workspaceId)
    await closeFinishedCreation(working)
    return { provider: "youtube", stream: result.stream, warning: result.reconciliationWarning ?? result.thumbnailError }
  }
  const params = attempt.provider === "zoom" ? zoomCreateParamsFromDraft(attempt.draft) : null
  if (!params) throw new Error(NO_SAVED_DETAILS)
  const meeting = await createZoomMeeting({ ...params, createAttempt: working, notifyDestinations }, attempt.workspaceId)
  await closeFinishedCreation(working)
  return { provider: "zoom", meeting, warning: meeting.reconciliationWarning ?? null }
}

/** Removes a saved creation from the list without creating anything. */
export async function dismissProviderCreation(attempt: ProviderCreateAttempt): Promise<void> {
  await acknowledgeProviderCreateAttempt(attempt)
}
