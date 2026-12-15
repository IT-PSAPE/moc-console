import type { ProviderCreateAttempt } from "./provider-create-attempt"
import { checkpointProviderCreateAttempt, ProviderCreateOutcomeError } from "./provider-create-attempt"
import { youtubeApiFetch } from "@/lib/youtube-client"
import { ProviderRequestError, providerRequestError } from "@/lib/provider-request-error"

export type CreatedBroadcast = {
  id: string
  snippet?: { title?: string; description?: string; scheduledStartTime?: string; thumbnails?: { default?: { url?: string }; medium?: { url?: string } } }
  status?: { privacyStatus?: string; selfDeclaredMadeForKids?: boolean }
  contentDetails?: { enableDvr?: boolean; enableEmbed?: boolean; enableAutoStart?: boolean; enableAutoStop?: boolean; latencyPreference?: string }
}
export type CreatedIngestion = { id: string; cdn?: { ingestionInfo?: { streamName?: string; ingestionAddress?: string } } }

const UNCONFIRMED_MESSAGES = {
  broadcastId: "YouTube didn't respond. Retry checks YouTube before creating it again.",
  streamId: "YouTube didn't confirm the stream setup. Retry to finish it.",
} as const

/** True when YouTube proved it refused the request: a client error, or its typed quota rejection. */
export function isYouTubeRejection(error: unknown): error is ProviderRequestError {
  if (!(error instanceof ProviderRequestError)) return false
  // A generic 429 from a gateway proves nothing; only the typed quota rejection does.
  if (error.status === 429) return error.code === "rate_limited"
  return error.status >= 400 && error.status < 500 && ![408, 409].includes(error.status)
}

async function createResource<T extends { id: string }>(path: string, body: unknown, key: "broadcastId" | "streamId", attempt: ProviderCreateAttempt): Promise<T> {
  const workspaceId = attempt.workspaceId!
  const generation = attempt.generation!
  await checkpointProviderCreateAttempt(attempt, { stage: "creating", operation: key, message: null })
  let result: T
  try {
    const response = await youtubeApiFetch(path, { workspaceId, generation, method: "POST", json: body })
    if (!response.ok) throw await providerRequestError(response, "YouTube could not create the resource")
    result = await response.json() as T
    if (!result.id) throw new Error("YouTube did not return the created resource identity")
  } catch (error) {
    // A refusal is settled by the caller, which also removes anything already created.
    if (isYouTubeRejection(error)) throw error
    const message = UNCONFIRMED_MESSAGES[key]
    await checkpointProviderCreateAttempt(attempt, { stage: "unconfirmed", message }).catch(() => undefined)
    throw new ProviderCreateOutcomeError(message, attempt)
  }
  attempt.remoteIds[key] = result.id
  try {
    await checkpointProviderCreateAttempt(attempt, { stage: "remote", operation: null, remoteIds: { ...attempt.remoteIds } })
  } catch {
    throw new ProviderCreateOutcomeError("YouTube created it, but the save did not finish. Retry to finish it.", attempt)
  }
  return result
}

async function readResource<T>(path: string, attempt: ProviderCreateAttempt): Promise<T> {
  const response = await youtubeApiFetch(path, { workspaceId: attempt.workspaceId!, generation: attempt.generation! })
  if (!response.ok) throw await providerRequestError(response, "Failed to confirm the known YouTube resource")
  const data = await response.json() as { items?: T[] }
  if (!data.items?.[0]) throw new Error("The known YouTube resource is unavailable.")
  return data.items[0]
}

export async function ensureYouTubeResources(attempt: ProviderCreateAttempt, broadcastBody: unknown, title: string): Promise<{ broadcast: CreatedBroadcast; ingestion: CreatedIngestion }> {
  const broadcast = attempt.remoteIds.broadcastId
    ? await readResource<CreatedBroadcast>(`/liveBroadcasts?part=snippet,status,contentDetails&id=${encodeURIComponent(attempt.remoteIds.broadcastId)}`, attempt)
    : await createResource<CreatedBroadcast>("/liveBroadcasts?part=snippet,status,contentDetails", broadcastBody, "broadcastId", attempt)
  const ingestion = attempt.remoteIds.streamId
    ? await readResource<CreatedIngestion>(`/liveStreams?part=snippet,cdn&id=${encodeURIComponent(attempt.remoteIds.streamId)}`, attempt)
    : await createResource<CreatedIngestion>("/liveStreams?part=snippet,cdn", { snippet: { title: `${title} - Stream` }, cdn: { frameRate: "variable", ingestionType: "rtmp", resolution: "variable" } }, "streamId", attempt)
  const response = await youtubeApiFetch(`/liveBroadcasts/bind?id=${encodeURIComponent(broadcast.id)}&part=id,contentDetails&streamId=${encodeURIComponent(ingestion.id)}`, { method: "POST", workspaceId: attempt.workspaceId!, generation: attempt.generation! })
  if (!response.ok) throw await providerRequestError(response, "Failed to bind the known YouTube stream. Retry to finish setup.")
  return { broadcast, ingestion }
}

/** Removes what YouTube created and returns the creation to ready, keeping it saved with the reason. */
export async function cleanupYouTubeAttempt(attempt: ProviderCreateAttempt, message: string | null = null): Promise<boolean> {
  for (const [key, path] of [["broadcastId", "liveBroadcasts"], ["streamId", "liveStreams"]] as const) {
    const id = attempt.remoteIds[key]
    if (!id) continue
    try {
      const response = await youtubeApiFetch(`/${path}?id=${encodeURIComponent(id)}`, { method: "DELETE", workspaceId: attempt.workspaceId!, generation: attempt.generation! })
      if (!response.ok && response.status !== 404) return false
    } catch { return false }
  }
  await checkpointProviderCreateAttempt(attempt, { stage: "ready", operation: null, remoteIds: {}, message })
  return true
}

/**
 * After YouTube refused a creation: removes any resources it made and leaves
 * the creation saved as ready with the reason. A quota refusal says nothing
 * about what exists, and a failed cleanup cannot prove it, so in those cases
 * the known ids stay and Retry finishes the creation instead.
 */
export async function releaseRejectedYouTubeAttempt(attempt: ProviderCreateAttempt, error: ProviderRequestError): Promise<void> {
  const message = error.message
  if (attempt.stage === "creating") await checkpointProviderCreateAttempt(attempt, { stage: "remote", operation: null, message })
  if (error.status === 429 && Object.keys(attempt.remoteIds).length) {
    await checkpointProviderCreateAttempt(attempt, { stage: "remote", operation: null, message }).catch(() => undefined)
    return
  }
  const cleaned = await cleanupYouTubeAttempt(attempt, message).catch(() => false)
  if (!cleaned) await checkpointProviderCreateAttempt(attempt, { stage: "remote", operation: null, message }).catch(() => undefined)
}
