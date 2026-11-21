import type { Stream } from "@moc/types/streams/stream"
import { getCurrentWorkspaceId } from "./current-workspace"
import { moc } from "@/lib/moc-client"
import {
  youtubeApiFetch,
  uploadThumbnail,
  updateVideoMetadata,
} from "@/lib/youtube-client"
import { fetchStreamById } from "./fetch-streams"
import { notifyStreamUpdated } from "./notify-event"
import { providerRequestError } from "@/lib/provider-request-error"
import { YOUTUBE_CATEGORY_REQUIRED, fetchYouTubeVideo, videoMetadata } from "@/lib/youtube-video-metadata"
import { MocApiError } from "@moc/sdk"
import { assertEditableChanges, editableValueMatches } from "@/utils/editable-changes"
import { getStreamEdit, updateBroadcastFields, type StreamEdit } from "./stream-edit"
import { changeVideoPlaylist } from "./youtube-playlist-membership"
import { describeThumbnailFailure, type ThumbnailSource } from "./stream-thumbnail"
import {
  getLocalStreamUpdate,
  persistLocalStreamUpdate,
} from "./stream-local"

export type { ThumbnailSource } from "./stream-thumbnail"
export { uploadStreamThumbnail } from "./stream-thumbnail"
export { syncStreamsFromYouTube } from "./youtube-broadcast-sync"
export { disconnectYouTube, saveStreamPreset } from "./youtube-connection-settings"

export { createStream } from "./create-youtube-stream"
export type { StreamMutationResult } from "./create-stream-types"
import type { StreamMutationResult } from "./create-stream-types"

export async function updateStream(
  original: Stream,
  values: Partial<StreamEdit>,
  thumbnail?: ThumbnailSource,
): Promise<StreamMutationResult> {
  const changes = getStreamEdit(original, values)
  if (changes.categoryId === null) throw new Error(YOUTUBE_CATEGORY_REQUIRED)
  const connection = await moc.streams.getYouTubeConnection(original.workspaceId)
  if (!connection) throw new Error("YouTube is not connected for this workspace")
  const generation = connection.generation
  const latest = await fetchStreamById(original.id, original.workspaceId)
  if (!latest) throw new Error("This stream is no longer available. Refresh streams before updating.")
  assertEditableChanges<Stream>(original, changes, latest)
  Object.assign(changes, await updateBroadcastFields(original, changes, generation))
  const stream = { ...latest, ...changes }

  // Update thumbnail if a new one was provided. Bytes were already resolved
  // and validated in the modal — no fetch here.
  let thumbnailUrl = stream.thumbnailUrl
  let thumbnailError: string | null = null
  if (thumbnail) {
    try {
      await uploadThumbnail(stream.youtubeBroadcastId, thumbnail.blob, stream.workspaceId, generation)
      const refreshed = await youtubeApiFetch(
        `/liveBroadcasts?part=snippet&id=${stream.youtubeBroadcastId}`,
        { workspaceId: stream.workspaceId, generation },
      )
      if (refreshed.ok) {
        const refreshedData = await refreshed.json()
        thumbnailUrl =
          refreshedData.items?.[0]?.snippet?.thumbnails?.medium?.url ?? thumbnailUrl
      }
    } catch (error) {
      thumbnailError = describeThumbnailFailure(error)
    }
  }

  // Only intentional metadata changes should trigger another replacement PUT.
  let clearPendingMetadata = false
  if ("categoryId" in changes || "tags" in changes || original.pendingMetadata) {
    const metadata = "categoryId" in changes || "tags" in changes
      ? await updateVideoMetadata(stream.youtubeBroadcastId, { categoryId: changes.categoryId, tags: changes.tags }, stream.workspaceId, generation, original.pendingMetadata ? undefined : { categoryId: original.categoryId, tags: original.tags })
      : videoMetadata(await fetchYouTubeVideo(stream.youtubeBroadcastId, stream.workspaceId, generation))
    if (original.pendingMetadata) Object.assign(changes, metadata)
    if ("categoryId" in changes) changes.categoryId = metadata.categoryId
    if ("tags" in changes) changes.tags = metadata.tags
    clearPendingMetadata = true
  }

  if ("playlistId" in changes) await changeVideoPlaylist(stream.youtubeBroadcastId, latest.playlistId, changes.playlistId ?? null, stream.workspaceId, generation)

  // The local API patches only edited fields. Its version check also catches a
  // write racing the provider request instead of replaying a stale whole row.
  const localValues = getLocalStreamUpdate({ ...changes, ...(clearPendingMetadata ? { pendingMetadata: null } : {}) }, thumbnail ? thumbnailUrl : undefined)
  if (Object.keys(localValues).length) {
    try {
      await persistLocalStreamUpdate(stream.id, localValues, stream.workspaceId, latest.updatedAt, generation)
    } catch (error) {
      const confirmed = await fetchStreamById(stream.id, stream.workspaceId).catch(() => undefined)
      const matches = confirmed && Object.entries(changes).every(([field, value]) => editableValueMatches(confirmed[field as keyof Stream], value))
        && (!thumbnail || confirmed.thumbnailUrl === thumbnailUrl) && (!clearPendingMetadata || confirmed.pendingMetadata === null)
      if (!matches) {
        if (!(error instanceof MocApiError && error.status === 409)) {
          try {
            await persistLocalStreamUpdate(stream.id, localValues, stream.workspaceId, latest.updatedAt, generation)
          } catch {
            return { stream: confirmed ?? { ...stream, thumbnailUrl }, thumbnailError, reconciliationWarning: "YouTube was updated, but the local record could not be saved. Refresh streams later to reconcile the change." }
          }
        } else {
          return { stream: confirmed ?? { ...stream, thumbnailUrl }, thumbnailError, reconciliationWarning: "YouTube was updated while this stream changed elsewhere. Refresh streams to reconcile the latest settings." }
        }
      }
    }
  }

  const saved = await fetchStreamById(stream.id, stream.workspaceId).catch(() => undefined) ?? { ...stream, thumbnailUrl }

  await notifyStreamUpdated(saved.id)

  return { stream: saved, thumbnailError, reconciliationWarning: null }
}

export async function deleteStream(stream: Stream): Promise<void> {
  const connection = await moc.streams.getYouTubeConnection(stream.workspaceId)
  if (!connection) throw new Error("YouTube is not connected for this workspace")
  const generation = connection.generation
  // Delete the YouTube broadcast first. Only if it's gone on YouTube's
  // side do we delete our row — so a failed external delete never leaves
  // an orphaned broadcast we can no longer reach from the app. A 404
  // means it was already removed on YouTube, which is success here.
  const response = await youtubeApiFetch(
    `/liveBroadcasts?id=${stream.youtubeBroadcastId}`,
    { method: "DELETE", workspaceId: stream.workspaceId, generation },
  )

  if (!response.ok && response.status !== 404) {
    throw await providerRequestError(response, "Failed to delete broadcast on YouTube; the stream was kept")
  }

  await moc.streams.deleteStream(stream.id, stream.workspaceId, generation)
}

export async function deleteLocalStreamRecord(id: string): Promise<void> {
  const workspaceId = await getCurrentWorkspaceId()
  const connection = await moc.streams.getYouTubeConnection(workspaceId)
  await moc.streams.deleteStream(id, workspaceId, connection?.generation)
}
