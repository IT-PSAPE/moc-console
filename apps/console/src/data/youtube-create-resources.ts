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

function definitive(error: unknown): boolean {
  return error instanceof ProviderRequestError && error.status >= 400 && error.status < 500 && ![408,409,429].includes(error.status)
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
    const message = error instanceof Error ? error.message : "YouTube did not confirm the creation outcome"
    // Only a typed quota rejection proves the POST was refused. A generic
    // gateway response still needs review, even if it has the same status.
    const rateLimited = error instanceof ProviderRequestError && error.status === 429 && error.code === "rate_limited"
    if (rateLimited || definitive(error)) {
      await checkpointProviderCreateAttempt(attempt, { stage: "remote", operation: null, message }).catch(() => undefined)
      if (rateLimited && !attempt.remoteIds.broadcastId) {
        await checkpointProviderCreateAttempt(attempt, { stage: "ready", message: null }).catch(() => undefined)
      }
      throw error
    }
    const guidance = key === "broadcastId"
      ? "Check the title and start time on YouTube. Only start a new request if the broadcast is missing."
      : "Your broadcast was created, but stream setup is unconfirmed. Check it in YouTube Studio before creating another."
    const reviewMessage = `${message.replace(/[.!]+$/, "")}. ${guidance}`
    await checkpointProviderCreateAttempt(attempt, { stage: "unconfirmed", message: reviewMessage }).catch(() => undefined)
    throw new ProviderCreateOutcomeError(reviewMessage, attempt, false)
  }
  attempt.remoteIds[key] = result.id
  try {
    await checkpointProviderCreateAttempt(attempt, { stage: "remote", operation: null, remoteIds: { ...attempt.remoteIds } })
  } catch {
    throw new ProviderCreateOutcomeError("YouTube created the resource, but its receipt could not be confirmed. Retry to save the known resource.", attempt, true)
  }
  return result
}

async function readResource<T>(path: string, attempt: ProviderCreateAttempt): Promise<T> {
  const response = await youtubeApiFetch(path, { workspaceId: attempt.workspaceId!, generation: attempt.generation! })
  if (!response.ok) throw await providerRequestError(response, "Failed to confirm the known YouTube resource")
  const data = await response.json() as { items?: T[] }
  if (!data.items?.[0]) throw new Error("The known YouTube resource is unavailable. Review its provider outcome before starting another creation.")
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

/** Called only after a definitive local precommit rejection and confirmed absence. */
export async function cleanupYouTubeAttempt(attempt: ProviderCreateAttempt): Promise<boolean> {
  for (const [key, path] of [["broadcastId", "liveBroadcasts"], ["streamId", "liveStreams"]] as const) {
    const id = attempt.remoteIds[key]
    if (!id) continue
    try {
      const response = await youtubeApiFetch(`/${path}?id=${encodeURIComponent(id)}`, { method: "DELETE", workspaceId: attempt.workspaceId!, generation: attempt.generation! })
      if (!response.ok && response.status !== 404) return false
    } catch { return false }
  }
  await checkpointProviderCreateAttempt(attempt, { stage: "ready", operation: null, remoteIds: {}, message: null })
  return true
}
