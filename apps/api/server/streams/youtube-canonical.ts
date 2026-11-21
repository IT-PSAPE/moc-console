import type { YouTubePlaylist } from "@moc/types/streams/stream"
import type { YouTubeStreamDetails, YouTubeVideo } from "@moc/types/streams/youtube"
import { ProviderDataIncompleteError } from "../provider-failure.js"
import { proxyYouTubeApiRequest } from "../youtube-api.js"

type Page<T> = { items: T[]; nextPageToken?: string }
type ReadPages = <T>(path: string) => AsyncIterable<Page<T>>
type Playlist = { id: string; snippet: { title: string }; contentDetails: { itemCount: number } }
type PlaylistItem = { contentDetails?: { videoId?: string } }
type Broadcast = { id: string; contentDetails?: { boundStreamId?: string } }
type Ingestion = { id: string; cdn?: { ingestionInfo?: { streamName?: string; ingestionAddress?: string } } }

const PAGE_SIZE = 50
const CONCURRENT_REQUESTS = 4

function createPageReader(workspaceId: string, generation: string): ReadPages {
  return async function* readPages<T>(path: string): AsyncGenerator<Page<T>> {
    const seen = new Set<string>()
    let pageToken: string | undefined
    do {
      const suffix = pageToken ? `&pageToken=${encodeURIComponent(pageToken)}` : ""
      const response = await proxyYouTubeApiRequest({ method: "GET", path: path + suffix, workspaceId, generation })
      const data = await response.json() as Page<T>
      if (!Array.isArray(data?.items) || (data.nextPageToken !== undefined && typeof data.nextPageToken !== "string")) {
        throw new ProviderDataIncompleteError("YouTube returned an incomplete resource list. Refresh streams to retry.")
      }
      pageToken = data.nextPageToken
      if (pageToken && seen.has(pageToken)) throw new ProviderDataIncompleteError("YouTube returned a repeated resource page. Refresh streams to retry.")
      if (pageToken) seen.add(pageToken)
      yield data
    } while (pageToken)
  }
}

async function collect<T>(pages: AsyncIterable<Page<T>>): Promise<T[]> {
  const result: T[] = []
  for await (const { items } of pages) result.push(...items)
  return result
}

async function readPlaylists(readPages: ReadPages): Promise<YouTubePlaylist[]> {
  const items = await collect(readPages<Playlist>(`/playlists?part=snippet,contentDetails&mine=true&maxResults=${PAGE_SIZE}`))
  return items.map((item) => ({ id: item.id, title: item.snippet.title, itemCount: item.contentDetails.itemCount }))
}

export async function fetchYouTubePlaylists(workspaceId: string, generation: string): Promise<YouTubePlaylist[]> {
  return readPlaylists(createPageReader(workspaceId, generation))
}

async function scanMemberships(playlist: YouTubePlaylist, pending: Set<string>, readPages: ReadPages): Promise<{ found: Set<string>; complete: boolean }> {
  const found = new Set<string>()
  // A filtered query checks one video. Scan only when pages look cheaper, and
  // spend at most one scan page per unresolved video (at most 50). If the
  // playlist size changed, switch to exact checks for the unresolved IDs.
  if (Math.ceil(playlist.itemCount / PAGE_SIZE) > pending.size) return { found, complete: false }

  const query = new URLSearchParams({ part: "contentDetails", playlistId: playlist.id, maxResults: String(PAGE_SIZE) })
  let remainingPages = pending.size
  let complete = true
  for await (const { items, nextPageToken } of readPages<PlaylistItem>(`/playlistItems?${query}`)) {
    for (const item of items) {
      const id = item?.contentDetails?.videoId
      if (typeof id !== "string" || !id) complete = false
      else if (pending.has(id)) found.add(id)
    }
    if (found.size === pending.size) return { found, complete: true }
    // Use the actual next page token. A catalog count is a planning estimate.
    remainingPages -= 1
    if (nextPageToken && remainingPages === 0) return { found, complete: false }
  }
  return { found, complete }
}

async function hasMembership(videoId: string, playlistId: string, readPages: ReadPages): Promise<boolean> {
  const query = new URLSearchParams({ part: "id", playlistId, videoId, maxResults: "1" })
  for await (const { items } of readPages<{ id: string }>(`/playlistItems?${query}`)) if (items.length) return true
  return false
}

async function indexMemberships(ids: string[], playlists: YouTubePlaylist[], readPages: ReadPages): Promise<Map<string, string>> {
  const pending = new Set(ids)
  const memberships = new Map<string, string>()
  const sorted = [...playlists].sort((left, right) => left.id.localeCompare(right.id))
  for (let offset = 0; offset < sorted.length && pending.size; offset += CONCURRENT_REQUESTS) {
    const batch = sorted.slice(offset, offset + CONCURRENT_REQUESTS)
    const scanned = await Promise.allSettled(batch.map((playlist) => scanMemberships(playlist, pending, readPages)))
    // Process results in playlist order even if their requests finish out of order.
    for (const [index, playlist] of batch.entries()) {
      if (!pending.size) break
      const scan = scanned[index]
      if (scan.status === "rejected") throw scan.reason
      for (const id of scan.value.found) if (pending.delete(id)) memberships.set(id, playlist.id)
      if (scan.value.complete) continue

      const unresolved = [...pending]
      for (let start = 0; start < unresolved.length; start += CONCURRENT_REQUESTS) {
        const present = await Promise.all(unresolved.slice(start, start + CONCURRENT_REQUESTS).map(async (id) => await hasMembership(id, playlist.id, readPages) ? id : null))
        for (const id of present) if (id && pending.delete(id)) memberships.set(id, playlist.id)
      }
    }
  }
  return memberships
}

export async function hydrateYouTubeBroadcasts(ids: string[], workspaceId: string, generation: string): Promise<YouTubeStreamDetails[]> {
  if (!ids.length) return []
  const readPages = createPageReader(workspaceId, generation)
  const filter = ids.map(encodeURIComponent).join(",")
  const [broadcasts, videos, playlists] = await Promise.all([
    collect(readPages<Broadcast>(`/liveBroadcasts?part=contentDetails&id=${filter}`)),
    collect(readPages<YouTubeVideo>(`/videos?part=snippet&id=${filter}`)),
    readPlaylists(readPages),
  ])
  const bindings = new Map(broadcasts.map((item) => [item.id, item.contentDetails?.boundStreamId ?? ""]))
  const metadata = new Map(videos.map((item) => [item.id, item.snippet]))
  const ingestionIds = [...new Set([...bindings.values()].filter(Boolean))]
  const ingestions = ingestionIds.length ? await collect(readPages<Ingestion>(`/liveStreams?part=cdn&id=${ingestionIds.map(encodeURIComponent).join(",")}`)) : []
  const memberships = await indexMemberships(ids, playlists, readPages)
  const setups = new Map(ingestions.map((item) => [item.id, item.cdn?.ingestionInfo]))
  return ids.map((id) => {
    const snippet = metadata.get(id)
    if (!bindings.has(id) || !snippet?.categoryId || (snippet.tags !== undefined && (!Array.isArray(snippet.tags) || snippet.tags.some((tag) => typeof tag !== "string")))) throw new ProviderDataIncompleteError("The broadcast's canonical metadata could not be loaded. Refresh streams to retry.")
    const binding = bindings.get(id) ?? ""
    const setup = setups.get(binding)
    return { youtube_broadcast_id: id, youtube_stream_id: binding, stream_key: setup?.streamName ?? null, ingestion_url: setup?.ingestionAddress ?? null, category_id: snippet.categoryId, tags: snippet.tags ?? [], playlist_id: memberships.get(id) ?? null }
  })
}
