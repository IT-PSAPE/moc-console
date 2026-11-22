import { useExclusiveTask } from '@/hooks/use-exclusive-task'
import { useObservedDelete } from '@/hooks/use-observed-delete'
import { useCreateIntent } from "@/hooks/use-create-intent"
import { useListDetailSelection } from "@/hooks/use-list-detail-selection"
import type { Broadcast } from "@moc/types/broadcast/broadcast"
import { useFeedback } from "@moc/ui/components/feedback/feedback-provider"
import { getErrorMessage } from "@moc/utils/get-error-message"
import { useCallback, useEffect, useMemo, useState } from "react"
import { useBroadcasts } from "./broadcasts-provider"
import type { BroadcastFormSubmit } from "./broadcast-editor-types"
import { getBroadcastUploads } from "./broadcast-playlist-item-data"

function matchesQuery(broadcast: Broadcast, query: string): boolean {
  if (`${broadcast.title} ${broadcast.description} ${broadcast.slug}`.toLowerCase().includes(query)) return true
  return broadcast.items.some((item) => item.title.toLowerCase().includes(query))
}

export function useBroadcastsCollection() {
  const { state: broadcastsState, actions: broadcastActions, meta: broadcastsMeta } = useBroadcasts()
  const { createBroadcast, deleteBroadcast, loadBroadcasts, refreshBroadcast, retryBroadcasts } = broadcastActions
  const { toast } = useFeedback()
  const [searchQuery, setSearchQuery] = useState("")
  const [editorOpen, setEditorOpen] = useState(false)

  useEffect(() => { void loadBroadcasts() }, [loadBroadcasts])

  const filtered = useMemo(() => {
    const query = searchQuery.trim().toLowerCase()
    if (!query) return broadcastsState.broadcasts
    return broadcastsState.broadcasts.filter((broadcast) => matchesQuery(broadcast, query))
  }, [broadcastsState.broadcasts, searchQuery])

  const detail = useListDetailSelection<Broadcast>(broadcastsState.broadcasts, { isLoading: broadcastsState.isInitialLoadingBroadcasts })
  const { close: closeDetail, select: selectBroadcast } = detail.actions

  const openCreate = useCallback(() => {
    setEditorOpen(true)
  }, [])

  useCreateIntent({ broadcast: broadcastsMeta.canCreate ? openCreate : undefined })

  const scope = `${broadcastsMeta.workspaceId ?? ''}:${detail.state.selectedItem?.id ?? ''}`
  const operation = useExclusiveTask(scope)

  async function remove(target: Broadcast, expectedUpdatedAt: string, signal: AbortSignal) {
    const result = await deleteBroadcast({ id: target.id, expectedUpdatedAt })
    if (signal.aborted) return
    closeDetail()
    if (result.storageCleanupError) {
      toast({
        title: "Broadcast deleted with incomplete file cleanup",
        description: getErrorMessage(result.storageCleanupError, "Some uploaded files could not be removed."),
        variant: "warning",
      })
    } else {
      toast({ title: "Broadcast deleted", variant: "success" })
    }
  }

  async function refresh(target: Broadcast, signal: AbortSignal): Promise<boolean> {
    const exists = await refreshBroadcast(target.id, signal)
    if (!exists && !signal.aborted) closeDetail()
    return exists
  }

  const deletion = useObservedDelete({
    scope,
    label: "broadcast",
    description: "This permanently deletes the playlist and all of its uploaded files. This can't be undone.",
    canDelete: broadcastsMeta.canDelete,
    operation, remove, refresh,
  })

  const submitEditor = useCallback(async ({ attempt, description, items, kind, onUploadStatusChange, title, signal }: BroadcastFormSubmit) => {
    const created = await createBroadcast({
      description,
      attempt,
      files: getBroadcastUploads(items),
      kind,
      onUploadStatusChange,
      title,
      signal,
    })
    signal?.throwIfAborted()
    selectBroadcast(created)
    toast({ title: "Broadcast created", variant: "success" })
  }, [createBroadcast, selectBroadcast, toast])

  const retry = useCallback(() => { void retryBroadcasts() }, [retryBroadcasts])

  return {
    state: {
      detailOpen: detail.state.isOpen,
      editorOpen,
      isInitialLoadingBroadcasts: broadcastsState.isInitialLoadingBroadcasts,
      loadError: broadcastsState.broadcastsError,
      searchQuery,
      selectedBroadcast: detail.state.selectedItem,
    },
    deleteDialog: deletion.dialog,
    actions: { closeDetail, openCreate, openDelete: deletion.open, retry, selectBroadcast, setEditorOpen, setSearchQuery, submitEditor },
    meta: {
      canCreate: broadcastsMeta.canCreate,
      canDelete: broadcastsMeta.canDelete && !operation.state.isPending,
      filtered,
      isFiltered: searchQuery.trim().length > 0,
    },
  }
}
