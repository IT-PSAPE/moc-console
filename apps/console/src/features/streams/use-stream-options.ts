import type { YouTubeCategory, YouTubePlaylist } from "@moc/types/streams/stream"
import type { SelectFieldItem } from "@moc/ui/components/form/select-field"
import { fetchCategories, fetchPlaylists } from "@/data/fetch-streams"
import { useWorkspaceResource } from "@/hooks/use-workspace-resource"
import { useWorkspace } from "@/lib/workspace-context"
import { useAuth } from "@/lib/auth-context"
import { ProviderRequestError } from "@/lib/provider-request-error"
import { useStreams } from "./streams-provider"

const emptyCategories: YouTubeCategory[] = []
const emptyPlaylists: YouTubePlaylist[] = []

function optionError(error: Error | null, resource: string): string | null {
  if (!error) return null
  if (error instanceof ProviderRequestError) {
    if (error.needsConnection) return `Reconnect YouTube in Settings to load ${resource}.`
    if (error.needsConfiguration) return error.message
  }
  return `Try again to load ${resource}.`
}

function retainSelection(items: SelectFieldItem<string>[], selectedId: string | null, label: string): SelectFieldItem<string>[] {
  if (!selectedId || items.some((item) => item.value === selectedId)) return items
  return [...items, { label: `Saved ${label} (${selectedId})`, value: selectedId }]
}

export function useStreamOptions(open: boolean, categoryId: string | null, playlistId: string | null, isEditing = false) {
  const { currentWorkspaceId } = useWorkspace()
  const { user } = useAuth()
  const { state: { youtubeConnection } } = useStreams()
  const owner = `${user?.id ?? "anonymous"}:${youtubeConnection?.channelId ?? "unconnected"}`
  const categories = useWorkspaceResource({ emptyValue: emptyCategories, fetcher: fetchCategories, resource: `youtube-categories:${owner}:US`, workspaceId: currentWorkspaceId, enabled: open })
  const playlists = useWorkspaceResource({ emptyValue: emptyPlaylists, fetcher: fetchPlaylists, resource: `youtube-playlists:${owner}`, workspaceId: currentWorkspaceId, enabled: open })
  const categoryError = optionError(categories.error ?? categories.refreshError, "categories")
  const playlistError = optionError(playlists.error ?? playlists.refreshError, "playlists")
  const categoryItems = retainSelection([...(isEditing ? [] : [{ label: "Default", value: "" }]), ...categories.data.map((category) => ({ label: category.title, value: category.id }))], categoryId, "category")
  const playlistItems = retainSelection([{ label: "None", value: "" }, ...playlists.data.map((playlist) => ({ label: `${playlist.title} (${playlist.itemCount} items)`, value: playlist.id }))], playlistId, "playlist")

  function retryCategories(): void { void categories.load(true) }
  function retryPlaylists(): void { void playlists.load(true) }

  return {
    categories: { items: categoryItems, error: categoryError, isFetching: categories.isFetching, disabled: categories.isLoading || Boolean(categoryError && !categories.hasData), retry: retryCategories },
    playlists: { items: playlistItems, error: playlistError, isFetching: playlists.isFetching, disabled: playlists.isLoading || Boolean(playlistError && !playlists.hasData), retry: retryPlaylists },
  }
}
