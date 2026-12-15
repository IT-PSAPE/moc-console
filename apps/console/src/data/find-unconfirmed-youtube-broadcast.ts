import type { ProviderCreateAttempt } from "@moc/types/streams/provider-create-attempt"
import type { Stream } from "@moc/types/streams/stream"
import { acknowledgeProviderCreateAttempt, checkpointProviderCreateAttempt } from "./provider-create-attempt"
import { fetchYouTubeBroadcasts } from "./fetch-youtube-broadcasts"
import { fetchStreams } from "./fetch-streams"
import { matchUnconfirmedCreation } from "./match-unconfirmed-creation"

/**
 * Before a saved YouTube creation is sent again, looks for the broadcast it
 * already made. A known broadcast id is used as is; an unconfirmed creation
 * without one is matched by title and time. A broadcast Console already saved,
 * by this creation or by sync, closes the creation and is returned. An
 * unsaved match is recorded on the creation so the normal resume path
 * finishes it. Nothing found returns null, and a failed lookup throws so
 * nothing is created blindly.
 */
export async function reconcileUnconfirmedYouTubeCreate(attempt: ProviderCreateAttempt, title: string): Promise<Stream | null> {
  if (!attempt.workspaceId || !attempt.generation) return null
  const known = attempt.remoteIds.broadcastId
  if (!known && attempt.stage !== "unconfirmed") return null
  const found = known ?? matchUnconfirmedCreation((await fetchYouTubeBroadcasts(attempt.workspaceId, attempt.generation)).map((broadcast) => ({ id: broadcast.id, title: broadcast.snippet.title, createdAt: broadcast.snippet.publishedAt })), attempt, title)
  if (!found) return null
  const local = (await fetchStreams(attempt.workspaceId)).find((stream) => stream.youtubeBroadcastId === found)
  if (local) {
    await acknowledgeProviderCreateAttempt(attempt)
    Object.assign(attempt, { stage: "reviewed" })
    return local
  }
  if (!known) await checkpointProviderCreateAttempt(attempt, { stage: "remote", operation: null, remoteIds: { broadcastId: found }, message: null })
  return null
}
