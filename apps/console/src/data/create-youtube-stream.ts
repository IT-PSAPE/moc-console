import { moc } from "@/lib/moc-client"
import { getCurrentWorkspaceId } from "./current-workspace"
import { fetchStreamById } from "./fetch-streams"
import { insertLocalStream, mapLocalStreamPayload, type LocalStreamInsertPayload } from "./stream-local"
import { notifyStreamCreated } from "./notify-event"
import { ensureYouTubeResources, cleanupYouTubeAttempt, isYouTubeRejection, releaseRejectedYouTubeAttempt } from "./youtube-create-resources"
import { createProviderCreateAttempt, prepareProviderCreateAttempt, checkpointProviderCreateAttempt, noteProviderCreateFailure, providerCreateFingerprint, ProviderCreateOutcomeError } from "./provider-create-attempt"
import { youtubeCreateDraft } from "./provider-create-draft"
import { reconcileUnconfirmedYouTubeCreate } from "./find-unconfirmed-youtube-broadcast"
import { finishYouTubeCreation } from "./youtube-create-metadata"
import type { CreateStreamParams, StreamMutationResult } from "./create-stream-types"
import { MocApiError } from "@moc/sdk"
import { youtubeWatchUrl } from "@moc/utils/youtube-broadcast"
import { assertNoProviderCreateIssues, youtubeCreateIssues } from "@/utils/provider-create-validation"
import { getErrorMessage } from "@moc/utils/get-error-message"

// YouTube requires a future timestamp, even when an operator wants to start immediately.
const IMMEDIATE_START_LEAD_MS = 60_000

export async function createStream(params: CreateStreamParams, requestedWorkspaceId?: string): Promise<StreamMutationResult> {
  const attempt = params.createAttempt ?? createProviderCreateAttempt()
  // Check what can be checked here before anything is saved or sent. A half-created broadcast must stay finishable.
  assertNoProviderCreateIssues(youtubeCreateIssues(params), Object.keys(attempt.remoteIds).length ? ["scheduledStartTime"] : [])
  const workspaceId = requestedWorkspaceId ?? await getCurrentWorkspaceId()
  const session = await moc.auth.getSession()
  if (!session?.user) throw new Error("Not authenticated")
  const connection = await moc.streams.getYouTubeConnection(workspaceId)
  if (!connection) throw new Error("YouTube is not connected for this workspace")
  // A teammate may have finished this saved creation from Streams while this form stayed open.
  const finished = attempt.revision > 0 && !["persisting", "complete"].includes(attempt.stage) ? await fetchStreamById(attempt.localId, workspaceId).catch(() => undefined) : undefined
  if (finished) return { stream: finished, thumbnailError: null, reconciliationWarning: finished.pendingMetadata?.message ?? null }
  const { notifyDestinations } = params
  const draft = youtubeCreateDraft(params)
  const fingerprint = await providerCreateFingerprint(draft)
  await prepareProviderCreateAttempt(attempt, "youtube", workspaceId, connection.generation, fingerprint, notifyDestinations, draft)
  const previous = await fetchStreamById(attempt.localId, workspaceId).catch(() => undefined)
  if (previous) {
    if (previous.youtubeBroadcastId !== attempt.remoteIds.broadcastId) throw new ProviderCreateOutcomeError("The saved creation belongs to another broadcast. Review Streams before retrying.", attempt)
    if (attempt.stage !== "persisting" && attempt.stage !== "complete") await checkpointProviderCreateAttempt(attempt, { stage: "persisting", operation: null, message: null }).catch(() => undefined)
    await checkpointProviderCreateAttempt(attempt, { stage: "complete", message: null }).catch(() => undefined)
    return { stream: previous, thumbnailError: null, reconciliationWarning: previous.pendingMetadata?.message ?? null }
  }
  const adopted = await reconcileUnconfirmedYouTubeCreate(attempt, params.title)
  if (adopted) return { stream: adopted, thumbnailError: null, reconciliationWarning: adopted.pendingMetadata?.message ?? null }
  const resolvedStartTime = params.scheduledStartTime || new Date(Date.now() + IMMEDIATE_START_LEAD_MS).toISOString()
  const broadcastBody = {
    snippet: { title: params.title, description: params.description || "", scheduledStartTime: resolvedStartTime },
    status: { privacyStatus: params.privacyStatus, selfDeclaredMadeForKids: params.isForKids },
    contentDetails: { enableAutoStart: params.enableAutoStart, enableAutoStop: params.enableAutoStop, enableDvr: params.enableDvr, enableEmbed: params.enableEmbed, latencyPreference: params.latencyPreference },
  }
  const localSaveWasAttempted = attempt.stage === "persisting" || attempt.stage === "complete"
  let payload: LocalStreamInsertPayload
  let thumbnailError: string | null = null
  let reconciliationWarning: string | null = null
  try {
    const resources = await ensureYouTubeResources(attempt, broadcastBody, params.title)
    const completed = await finishYouTubeCreation(params, resources, workspaceId, connection.generation)
    thumbnailError = completed.thumbnailError
    reconciliationWarning = completed.pendingMetadata?.message ?? null
    const { broadcast, ingestion } = resources
    const snippet = broadcast.snippet ?? {}
    const status = broadcast.status ?? {}
    const details = broadcast.contentDetails ?? {}
    payload = {
      id: attempt.localId, workspace_id: workspaceId, request_id: params.requestId ?? null,
      youtube_broadcast_id: broadcast.id, youtube_stream_id: ingestion.id,
      title: snippet.title ?? params.title, description: snippet.description ?? params.description,
      thumbnail_url: completed.thumbnailUrl, privacy_status: status.privacyStatus ?? params.privacyStatus,
      is_for_kids: status.selfDeclaredMadeForKids ?? params.isForKids,
      scheduled_start_time: snippet.scheduledStartTime ?? resolvedStartTime,
      stream_status: "created", stream_url: youtubeWatchUrl(broadcast.id),
      stream_key: ingestion.cdn?.ingestionInfo?.streamName ?? null, ingestion_url: ingestion.cdn?.ingestionInfo?.ingestionAddress ?? null,
      category_id: completed.metadata?.categoryId ?? null, tags: completed.metadata?.tags ?? [], pending_metadata: completed.pendingMetadata,
      latency_preference: details.latencyPreference ?? params.latencyPreference,
      enable_dvr: details.enableDvr ?? params.enableDvr, enable_embed: details.enableEmbed ?? params.enableEmbed,
      enable_auto_start: details.enableAutoStart ?? params.enableAutoStart, enable_auto_stop: details.enableAutoStop ?? params.enableAutoStop,
      playlist_id: params.playlistId, created_by: session.user.id,
    }
  } catch (error) {
    if (error instanceof ProviderCreateOutcomeError) throw error
    // A refusal keeps the creation saved and ready for Retry, after anything YouTube made is removed.
    if (!localSaveWasAttempted && isYouTubeRejection(error)) {
      await releaseRejectedYouTubeAttempt(attempt, error)
      throw error
    }
    const message = getErrorMessage(error, "Retry to finish the known YouTube creation.")
    await noteProviderCreateFailure(attempt, message)
    if (Object.keys(attempt.remoteIds).length) throw new ProviderCreateOutcomeError(message, attempt)
    throw error
  }
  try { await checkpointProviderCreateAttempt(attempt, { stage: "persisting", operation: null, message: null }) }
  catch { throw new ProviderCreateOutcomeError("YouTube created this stream, but the save did not finish. Retry to save the same stream.", attempt) }
  try {
    await insertLocalStream(payload, connection.generation)
  } catch (error) {
    let confirmedAbsent = false
    const persisted = await fetchStreamById(attempt.localId, workspaceId).then((row) => { confirmedAbsent = !row; return row }).catch(() => undefined)
    if (persisted?.youtubeBroadcastId === payload.youtube_broadcast_id) {
      await checkpointProviderCreateAttempt(attempt, { stage: "complete", message: null }).catch(() => undefined)
      return { stream: persisted, thumbnailError, reconciliationWarning }
    }
    const rejected = error instanceof MocApiError && error.status >= 400 && error.status < 500 && ![408,409,429].includes(error.status)
    if (rejected && confirmedAbsent && await cleanupYouTubeAttempt(attempt, error.message).catch(() => false)) throw error
    const message = "YouTube created this stream, but the save did not finish. Retry to save the same stream."
    await noteProviderCreateFailure(attempt, message)
    throw new ProviderCreateOutcomeError(message, attempt)
  }
  const saved = await fetchStreamById(attempt.localId, workspaceId).catch(() => undefined) ?? mapLocalStreamPayload(payload)
  await checkpointProviderCreateAttempt(attempt, { stage: "complete", message: null }).catch(() => undefined)
  // The insert queues delivery; an immediate dispatch must not hold up the saved result.
  void notifyStreamCreated(saved.id, attempt.notifyDestinations == null ? notifyDestinations : undefined)
  return { stream: saved, thumbnailError, reconciliationWarning }
}
