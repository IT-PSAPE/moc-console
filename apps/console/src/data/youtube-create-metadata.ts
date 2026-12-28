import type { PendingStreamMetadata, YouTubeVideoMetadata } from "@moc/types/streams/youtube"
import type { CreateStreamParams } from "./create-stream-types"
import type { CreatedBroadcast, CreatedIngestion } from "./youtube-create-resources"
import { youtubeApiFetch, uploadThumbnail, updateVideoMetadata } from "@/lib/youtube-client"
import { fetchYouTubeVideo, videoMetadata } from "@/lib/youtube-video-metadata"
import { describeThumbnailFailure } from "./stream-thumbnail"
import { changeVideoPlaylist } from "./youtube-playlist-membership"
import { getErrorMessage } from "@moc/utils/get-error-message"

export async function finishYouTubeCreation(params: CreateStreamParams, resources: { broadcast: CreatedBroadcast; ingestion: CreatedIngestion }, workspaceId: string, generation: string): Promise<{ thumbnailUrl: string | null; thumbnailError: string | null; metadata: YouTubeVideoMetadata | null; pendingMetadata: PendingStreamMetadata | null }> {
  const { broadcast } = resources
  let thumbnailUrl = broadcast.snippet?.thumbnails?.medium?.url ?? broadcast.snippet?.thumbnails?.default?.url ?? null
  let thumbnailError: string | null = null
  if (params.thumbnail) {
    try {
      await uploadThumbnail(broadcast.id, params.thumbnail.blob, workspaceId, generation)
      const response = await youtubeApiFetch(`/liveBroadcasts?part=snippet&id=${encodeURIComponent(broadcast.id)}`, { workspaceId, generation })
      if (response.ok) {
        const data = await response.json() as { items?: CreatedBroadcast[] }
        thumbnailUrl = data.items?.[0]?.snippet?.thumbnails?.medium?.url ?? thumbnailUrl
      }
    } catch (error) { thumbnailError = describeThumbnailFailure(error) }
  }
  let metadata: YouTubeVideoMetadata | null = null
  let pendingMetadata: PendingStreamMetadata | null = null
  const desired = { ...(params.categoryId ? { categoryId: params.categoryId } : {}), ...(params.tags.length ? { tags: params.tags } : {}) }
  try {
    metadata = Object.keys(desired).length
      ? await updateVideoMetadata(broadcast.id, desired, workspaceId, generation)
      : videoMetadata(await fetchYouTubeVideo(broadcast.id, workspaceId, generation))
  } catch (error) {
    // The broadcast already exists. Persist actual values and failed intent;
    // retry belongs to its editor rather than a second provider creation.
    metadata = await fetchYouTubeVideo(broadcast.id, workspaceId, generation).then(videoMetadata).catch(() => null)
    const matched = metadata && (desired.categoryId === undefined || desired.categoryId === metadata.categoryId) && (desired.tags === undefined || JSON.stringify(desired.tags) === JSON.stringify(metadata.tags))
    if (!matched) pendingMetadata = { ...desired, message: `The stream was created, but its video metadata could not be confirmed. Open Edit and save to retry. ${getErrorMessage(error, "")}`.trim() }
  }
  if (params.playlistId) await changeVideoPlaylist(broadcast.id, null, params.playlistId, workspaceId, generation)
  return { thumbnailUrl, thumbnailError, metadata, pendingMetadata }
}
