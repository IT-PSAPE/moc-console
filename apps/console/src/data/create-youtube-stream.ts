import { moc } from "@/lib/moc-client"
import { getCurrentWorkspaceId } from "./current-workspace"
import { fetchStreamById } from "./fetch-streams"
import { insertLocalStream, mapLocalStreamPayload, type LocalStreamInsertPayload } from "./stream-local"
import { notifyStreamCreated } from "./notify-event"
import { ensureYouTubeResources, cleanupYouTubeAttempt } from "./youtube-create-resources"
import { createProviderCreateAttempt, prepareProviderCreateAttempt, checkpointProviderCreateAttempt, providerCreateFingerprint, providerCreateBlobFingerprint, ProviderCreateOutcomeError } from "./provider-create-attempt"
import { finishYouTubeCreation } from "./youtube-create-metadata"
import type { CreateStreamParams, StreamMutationResult } from "./create-stream-types"
import { ProviderRequestError } from "@/lib/provider-request-error"
import { MocApiError } from "@moc/sdk"
import { youtubeWatchUrl } from "@moc/utils/youtube-broadcast"

// YouTube requires a future timestamp, even when an operator wants to start immediately.
const IMMEDIATE_START_LEAD_MS = 60_000

export async function createStream(params: CreateStreamParams, requestedWorkspaceId?: string): Promise<StreamMutationResult> {
  const workspaceId = requestedWorkspaceId ?? await getCurrentWorkspaceId()
  const session = await moc.auth.getSession()
  if (!session?.user) throw new Error("Not authenticated")
  const connection = await moc.streams.getYouTubeConnection(workspaceId)
  if (!connection) throw new Error("YouTube is not connected for this workspace")
  const attempt = params.createAttempt ?? createProviderCreateAttempt()
  const { createAttempt: ignoredAttempt, thumbnail, notifyDestinations, ...intent } = params
  void ignoredAttempt
  const thumbnailBytes = thumbnail ? await providerCreateBlobFingerprint(thumbnail.blob) : null
  const fingerprint = await providerCreateFingerprint({ ...intent, thumbnailBytes })
  await prepareProviderCreateAttempt(attempt, "youtube", workspaceId, connection.generation, fingerprint, notifyDestinations)
  const previous = await fetchStreamById(attempt.localId, workspaceId).catch(() => undefined)
  if (previous) {
    if (previous.youtubeBroadcastId !== attempt.remoteIds.broadcastId) throw new ProviderCreateOutcomeError("The saved creation belongs to another broadcast. Review Streams before retrying.", attempt, false)
    await checkpointProviderCreateAttempt(attempt, { stage: "complete", message: null }).catch(() => undefined)
    return { stream: previous, thumbnailError: null, reconciliationWarning: previous.pendingMetadata?.message ?? null }
  }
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
    if (!localSaveWasAttempted && error instanceof ProviderRequestError && error.status >= 400 && error.status < 500 && ![408,409,429].includes(error.status)) {
      const cleaned = await cleanupYouTubeAttempt(attempt).catch(() => false)
      throw new ProviderRequestError(cleaned ? error.message : `${error.message} Cleanup could not remove every created YouTube resource. Review the provider outcome.`, error.code, error.status)
    }
    if (Object.keys(attempt.remoteIds).length) throw new ProviderCreateOutcomeError(error instanceof Error ? error.message : "Retry to finish the known YouTube creation.", attempt, true)
    throw error
  }
  try { await checkpointProviderCreateAttempt(attempt, { stage: "persisting", operation: null }) }
  catch { throw new ProviderCreateOutcomeError("YouTube created this stream, but its save receipt could not be confirmed. Retry to save the same stream.", attempt, true) }
  try {
    await insertLocalStream(payload, connection.generation)
  } catch (error) {
    let confirmedAbsent = false
    const persisted = await fetchStreamById(attempt.localId, workspaceId).then((row) => { confirmedAbsent = !row; return row }).catch(() => undefined)
    if (persisted?.youtubeBroadcastId === payload.youtube_broadcast_id) {
      await checkpointProviderCreateAttempt(attempt, { stage: "complete" }).catch(() => undefined)
      return { stream: persisted, thumbnailError, reconciliationWarning }
    }
    const rejected = error instanceof MocApiError && error.status >= 400 && error.status < 500 && ![408,409,429].includes(error.status)
    if (rejected && confirmedAbsent && await cleanupYouTubeAttempt(attempt).catch(() => false)) throw error
    throw new ProviderCreateOutcomeError("YouTube created this stream, but its local save could not be confirmed. Retry to reconcile the same stream; its provider resources have been kept.", attempt, true)
  }
  const saved = await fetchStreamById(attempt.localId, workspaceId).catch(() => undefined) ?? mapLocalStreamPayload(payload)
  await checkpointProviderCreateAttempt(attempt, { stage: "complete", message: null }).catch(() => undefined)
  // The insert queues delivery; an immediate dispatch must not hold up the saved result.
  void notifyStreamCreated(saved.id, attempt.notifyDestinations == null ? notifyDestinations : undefined)
  return { stream: saved, thumbnailError, reconciliationWarning }
}
