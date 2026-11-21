import type { ProviderRequestOptions } from "@moc/sdk/integrations"
import { providerProxyPath } from "./provider-proxy-path"
import { checkProviderApiResponse, providerRequestError } from "./provider-request-error"
import { moc } from "@/lib/moc-client"

export async function youtubeApiFetch(path: string, options: ProviderRequestOptions & { workspaceId: string; generation?: string }): Promise<Response> {
  if (!options.workspaceId) throw new Error("Select a workspace before contacting YouTube")
  const { generation, ...requestOptions } = options
  const headers = new Headers(options.headers)
  if (generation !== undefined) headers.set("X-MOC-Integration-Generation", generation)
  const response = await moc.integrations.youtubeRequest(providerProxyPath(path), { ...requestOptions, headers })
  return checkProviderApiResponse(response)
}

/** Reads a blob as base64, without the `data:…;base64,` prefix. */
function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onerror = () => reject(new Error("The thumbnail image could not be read"))
    reader.onload = () => {
      const result = String(reader.result)
      const comma = result.indexOf(",")
      if (comma === -1) reject(new Error("The thumbnail image could not be read"))
      else resolve(result.slice(comma + 1))
    }
    reader.readAsDataURL(blob)
  })
}

/**
 * Sends the image inside a JSON envelope rather than as a raw binary body: the
 * proxy re-encodes it to bytes and forwards it to YouTube with the real image
 * content type. A raw body depends on the serverless runtime passing binary
 * through untouched, and a body it treats as text arrives corrupt — which
 * YouTube rejects as an invalid image.
 */
export async function uploadThumbnail(videoId: string, file: Blob, workspaceId: string, generation?: string): Promise<void> {
  const image = await blobToBase64(file)
  const response = await youtubeApiFetch(`/thumbnails/set?videoId=${encodeURIComponent(videoId)}&uploadType=media`, {
    workspaceId, generation,
    method: "POST",
    body: JSON.stringify({ image, contentType: file.type || "image/jpeg" }),
  })

  if (!response.ok) {
    throw await providerRequestError(response, "Failed to upload thumbnail")
  }
}

/**
 * The channel the stored connection currently authenticates as, or null when
 * YouTube did not answer. Callers use it to check that the connection still
 * points at the channel the workspace recorded, so a connection repointed at
 * another Google account is not mistaken for the workspace's own channel.
 */
export async function fetchAuthenticatedChannelId(workspaceId: string, generation?: string): Promise<string | null> {
  const response = await youtubeApiFetch("/channels?part=id&mine=true", { workspaceId, generation })
  if (!response.ok) return null

  const data = await response.json() as { items?: Array<{ id?: string }> }
  return data.items?.[0]?.id ?? null
}

export async function fetchVideoCategories(workspaceId: string, regionCode = "US") {
  const response = await youtubeApiFetch(
    `/videoCategories?part=snippet&regionCode=${encodeURIComponent(regionCode)}`,
    { workspaceId },
  )

  if (!response.ok) {
    throw await providerRequestError(response, "Failed to fetch video categories")
  }

  const data = await response.json()
  return (data.items ?? [])
    .filter((item: { snippet: { assignable: boolean } }) => item.snippet.assignable)
    .map((item: { id: string; snippet: { title: string } }) => ({
      id: item.id,
      title: item.snippet.title,
    }))
}

export async function fetchChannelPlaylists(workspaceId: string) {
  const connection = await moc.streams.getYouTubeConnection(workspaceId)
  if (!connection) throw new Error("YouTube is not connected for this workspace")
  return moc.streams.listYouTubePlaylists(workspaceId, connection.generation)
}

export async function addVideoToPlaylist(playlistId: string, videoId: string, workspaceId: string, generation?: string): Promise<void> {
  const response = await youtubeApiFetch("/playlistItems?part=snippet", {
    workspaceId, generation,
    method: "POST",
    body: JSON.stringify({
      snippet: {
        playlistId,
        resourceId: {
          kind: "youtube#video",
          videoId,
        },
      },
    }),
  })

  if (!response.ok) {
    throw await providerRequestError(response, "Failed to add video to playlist")
  }
}

export { updateVideoMetadata } from "./youtube-video-metadata"
