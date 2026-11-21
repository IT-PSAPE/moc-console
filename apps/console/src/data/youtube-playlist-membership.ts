import { addVideoToPlaylist, youtubeApiFetch } from "@/lib/youtube-client"
import { providerRequestError } from "@/lib/provider-request-error"

async function membershipIds(playlistId: string, videoId: string, workspaceId: string, generation?: string): Promise<string[]> {
  const ids: string[] = []
  let pageToken: string | undefined
  do {
    const query = new URLSearchParams({ part: "id", playlistId, videoId, maxResults: "50" })
    if (pageToken) query.set("pageToken", pageToken)
    const response = await youtubeApiFetch(`/playlistItems?${query}`, { workspaceId, generation })
    if (!response.ok) throw await providerRequestError(response, "Failed to read playlist membership")
    const data = await response.json() as { items?: Array<{ id?: string }>; nextPageToken?: string }
    if (!Array.isArray(data.items) || data.items.some((item) => !item.id)) throw new Error("The playlist membership could not be confirmed")
    for (const item of data.items) if (item.id) ids.push(item.id)
    pageToken = data.nextPageToken
  } while (pageToken)
  return ids
}

/** Add before removing, and read membership on every retry to avoid duplicates. */
export async function changeVideoPlaylist(videoId: string, previousId: string | null, nextId: string | null, workspaceId: string, generation?: string): Promise<void> {
  if (previousId === nextId) return
  if (nextId && !(await membershipIds(nextId, videoId, workspaceId, generation)).length) {
    try {
      await addVideoToPlaylist(nextId, videoId, workspaceId, generation)
    } catch (error) {
      // A lost insert acknowledgement may have committed on YouTube. Only a
      // confirmed matching item permits proceeding to remove the old one.
      const confirmed = await membershipIds(nextId, videoId, workspaceId, generation).catch(() => [])
      if (!confirmed.length) throw error
    }
  }
  if (previousId) {
    for (const id of await membershipIds(previousId, videoId, workspaceId, generation)) {
      const response = await youtubeApiFetch(`/playlistItems?id=${encodeURIComponent(id)}`, { method: "DELETE", workspaceId, generation })
      if (!response.ok && response.status !== 404) throw await providerRequestError(response, "Failed to remove the previous playlist membership. Retry this update to finish the move.")
    }
  }
}
