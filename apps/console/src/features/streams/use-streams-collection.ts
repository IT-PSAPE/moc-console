import { useCallback, useMemo, useState } from "react"
import { useSearchParams } from "react-router-dom"
import type { Stream } from "@moc/types/streams/stream"
import type { ZoomMeeting } from "@moc/types/streams/zoom"
import { useCreateIntent } from "@/hooks/use-create-intent"
import { useQueryText } from "@/hooks/use-query-text"
import type { CreateStreamTab } from "./create-stream-drafts-context"
import { createStreamListEntries } from "./stream-list-entry"
import { useStreamListDetail } from "./stream-list-detail"
import { usePendingCreations } from "./use-pending-creations"
import { useYouTubeStreams } from "./use-youtube-streams"
import { useZoomMeetings } from "./use-zoom-meetings"

export function useStreamsCollection() {
  const [searchQuery, setSearchQuery] = useQueryText()
  const [createOpen, setCreateOpenState] = useState(false)
  const [deferSyncForVisit, setDeferSyncForVisit] = useState(false)
  const [createTab, setCreateTab] = useState<CreateStreamTab | undefined>(undefined)
  const [filterOpen, setFilterOpen] = useState(false)
  const detail = useStreamListDetail()
  const [searchParams] = useSearchParams()
  const intent = searchParams.get("create")
  // A collection sync can import and announce broadcasts. Defer it while a
  // direct link opens the creation dialog.
  const hasCreateIntent = intent === "stream" || intent === "meeting"
  const syncOnEntry = !createOpen && !hasCreateIntent && !deferSyncForVisit
  const pending = usePendingCreations()
  const refreshPending = pending.actions.refresh
  const youtube = useYouTubeStreams(searchQuery, syncOnEntry)
  const zoom = useZoomMeetings(searchQuery, syncOnEntry)
  const listEntries = useMemo(
    () => createStreamListEntries(youtube.meta.filters.filtered, zoom.meta.filters.filtered),
    [youtube.meta.filters.filtered, zoom.meta.filters.filtered],
  )

  const youtubeAvailable = youtube.meta.isConnected && youtube.meta.canCreate
  const zoomAvailable = zoom.meta.isConnected && zoom.meta.canCreate
  const canSync = (youtube.meta.isConnected && youtube.meta.canSync)
    || (zoom.meta.isConnected && zoom.meta.canSync)
  const isConnected = youtube.meta.isConnected || zoom.meta.isConnected
  const activeFilterCount = (youtube.meta.isConnected ? youtube.meta.filters.activeFilterCount : 0) + (zoom.meta.isConnected ? zoom.meta.filters.activeFilterCount : 0)
  const hasActiveFilters = activeFilterCount > 0
  const syncYouTube = youtube.actions.sync
  const syncZoom = zoom.actions.sync
  const isInitialLoading = youtube.meta.isInitialLoading || zoom.meta.isInitialLoading
  const openStreamDetail = detail.actions.selectStream
  const openMeetingDetail = detail.actions.selectMeeting

  const setCreateOpen = useCallback((open: boolean) => {
    setCreateOpenState(open)
    if (!open) void refreshPending()
  }, [refreshPending])
  const openCreate = useCallback(() => {
    setCreateTab(undefined)
    setCreateOpenState(true)
  }, [])
  const openCreateStream = useCallback(() => {
    setDeferSyncForVisit(true)
    setCreateTab('youtube')
    setCreateOpenState(true)
  }, [])
  const openCreateMeeting = useCallback(() => {
    setDeferSyncForVisit(true)
    setCreateTab('zoom')
    setCreateOpenState(true)
  }, [])
  const openFilters = useCallback(() => setFilterOpen(true), [])
  const syncConnected = useCallback(async () => {
    const tasks: Promise<void>[] = []
    if (youtube.meta.isConnected && youtube.meta.canSync) tasks.push(syncYouTube())
    if (zoom.meta.isConnected && zoom.meta.canSync) tasks.push(syncZoom())
    tasks.push(refreshPending())
    await Promise.all(tasks)
  }, [refreshPending, syncYouTube, syncZoom, youtube.meta.canSync, youtube.meta.isConnected, zoom.meta.canSync, zoom.meta.isConnected])

  useCreateIntent({ stream: youtubeAvailable ? openCreateStream : undefined, meeting: zoomAvailable ? openCreateMeeting : undefined }, !isInitialLoading)

  const selectStream = useCallback((stream: Stream) => {
    openStreamDetail(stream, youtube.actions.edit, youtube.actions.remove)
  }, [openStreamDetail, youtube.actions.edit, youtube.actions.remove])

  const selectMeeting = useCallback((meeting: ZoomMeeting) => {
    openMeetingDetail(meeting, zoom.actions.edit, zoom.actions.remove)
  }, [openMeetingDetail, zoom.actions.edit, zoom.actions.remove])

  return {
    state: { searchQuery, createOpen, createTab, filterOpen },
    actions: { setSearchQuery, setCreateOpen, openCreate, setFilterOpen, openFilters, syncConnected, selectStream, selectMeeting },
    meta: {
      listEntries,
      youtube,
      zoom,
      pending,
      youtubeAvailable,
      zoomAvailable,
      canCreate: youtubeAvailable || zoomAvailable,
      canSync,
      isConnected,
      isInitialLoading,
      isSyncing: youtube.state.isSyncing || zoom.state.isSyncing,
      hasActiveFilters,
      activeFilterCount,
    },
  }
}
