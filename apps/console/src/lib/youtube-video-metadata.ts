import type { YouTubeVideo, YouTubeVideoMetadata } from "@moc/types/streams/youtube"
import { ProviderRequestError, providerRequestError } from "./provider-request-error"
import { youtubeApiFetch } from "./youtube-api"

export const YOUTUBE_CATEGORY_REQUIRED = "YouTube requires a category. Choose a category to save this change."

function isCanonicalVideo(video: Partial<YouTubeVideo> | undefined, videoId: string): video is YouTubeVideo {
  return video?.id === videoId && typeof video.etag === "string" && !!video.etag && typeof video.snippet?.title === "string" && typeof video.snippet.categoryId === "string" && !!video.snippet.categoryId && (video.snippet.tags === undefined || (Array.isArray(video.snippet.tags) && video.snippet.tags.every((tag) => typeof tag === "string")))
}

export async function fetchYouTubeVideo(videoId: string, workspaceId: string, generation?: string): Promise<YouTubeVideo> {
  const response = await youtubeApiFetch(`/videos?part=snippet&id=${encodeURIComponent(videoId)}`, { workspaceId, generation })
  if (!response.ok) throw await providerRequestError(response, "Failed to fetch video metadata")
  const data = await response.json() as { items?: YouTubeVideo[] }
  const video = data.items?.find((item) => item.id === videoId)
  if (!isCanonicalVideo(video, videoId)) throw new Error("The video's current metadata could not be confirmed. Refresh streams before updating.")
  return video
}

export function videoMetadata(video: YouTubeVideo): YouTubeVideoMetadata {
  return { categoryId: video.snippet.categoryId, tags: video.snippet.tags ?? [] }
}

export async function updateVideoMetadata(videoId: string, metadata: { categoryId?: string | null; tags?: string[] }, workspaceId: string, generation?: string, original?: { categoryId: string | null; tags: string[] }): Promise<YouTubeVideoMetadata> {
  if (metadata.categoryId === null) throw new Error(YOUTUBE_CATEGORY_REQUIRED)
  const current = await fetchYouTubeVideo(videoId, workspaceId, generation)
  const actual = videoMetadata(current)
  for (const field of ["categoryId", "tags"] as const) {
    if (original && metadata[field] !== undefined && JSON.stringify(original[field]) !== JSON.stringify(actual[field]) && JSON.stringify(metadata[field]) !== JSON.stringify(actual[field])) {
      throw new ProviderRequestError("The video's metadata changed after you opened it. Reopen the editor to review the latest values.", "conflict", 409)
    }
  }
  const snippet = { ...current.snippet }
  if (metadata.categoryId !== undefined) snippet.categoryId = metadata.categoryId
  if (metadata.tags !== undefined) snippet.tags = metadata.tags
  if ((metadata.categoryId === undefined || metadata.categoryId === actual.categoryId) && (metadata.tags === undefined || JSON.stringify(metadata.tags) === JSON.stringify(actual.tags))) return actual
  const response = await youtubeApiFetch("/videos?part=snippet", {
    workspaceId, generation, method: "PUT", headers: { "If-Match": current.etag },
    body: JSON.stringify({ id: videoId, snippet: {
      title: snippet.title, description: snippet.description ?? "", categoryId: snippet.categoryId,
      tags: snippet.tags ?? [], ...(snippet.defaultLanguage ? { defaultLanguage: snippet.defaultLanguage } : {}),
    } }),
  })
  if (!response.ok) throw await providerRequestError(response, "Failed to update video metadata")
  const accepted = await response.json() as Partial<YouTubeVideo>
  const canonical = isCanonicalVideo(accepted, videoId)
    ? accepted : await fetchYouTubeVideo(videoId, workspaceId, generation)
  return videoMetadata(canonical)
}
