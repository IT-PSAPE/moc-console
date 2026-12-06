import { useEffect, useRef } from "react"
import { useRequestFilters } from "@/features/requests/use-request-filters"
import { useRequests } from "@/features/requests/request-provider"
import { useViewQuery } from "@/hooks/use-view-query"
import { useIsLandscape } from "@moc/ui/hooks/use-is-landscape"
import type { Request } from "@moc/types/requests"
import { useListDetailSelection } from "@/hooks/use-list-detail-selection"
import { useRequestWorkView } from "@/features/requests/use-request-work-view"

const requestViews = ["list", "kanban", "calendar"] as const

export function useRequestsScreen() {
  const [view, setView] = useViewQuery(requestViews, "list")
  const isLandscape = useIsLandscape()
  const activeView = isLandscape && view === "kanban" ? "list" : view
  const {
    state: { allRequests, isLoadingActive, isLoadingArchived, isLoadingCategories, isInitialLoadingActive, isInitialLoadingArchived, isInitialLoadingCategories, activeError, archivedError, categoriesError },
    actions: { loadActiveRequests, loadArchivedRequests, retryActiveRequests, retryArchivedRequests, retryCategories },
  } = useRequests()
  const filters = useRequestFilters(allRequests)
  const { includesArchived } = filters
  const loadsArchived = includesArchived
  const workView = useRequestWorkView(filters.filtered)
  const isInitialLoading = isInitialLoadingActive || isInitialLoadingCategories || workView.meta.isInitialLoading
  const detail = useListDetailSelection<Request>(allRequests, { isLoading: isInitialLoading })
  const { close: closeDetail, select: selectRequest } = detail.actions
  const refreshAssigned = workView.actions.retry
  const workViewType = workView.meta.view
  const canResetResultFilters = filters.hasActiveFilters || Boolean(filters.filters.search.trim()) || workViewType !== "all"
  const previousSelectedId = useRef(detail.state.selectedId)

  useEffect(() => {
    void loadActiveRequests()
  }, [loadActiveRequests])

  useEffect(() => {
    if (loadsArchived) void loadArchivedRequests()
  }, [loadsArchived, loadArchivedRequests])

  useEffect(() => {
    if (activeView !== "list") closeDetail()
  }, [activeView, closeDetail])

  useEffect(() => {
    if (previousSelectedId.current && !detail.state.selectedId && (workViewType === "assigned" || workViewType === "unassigned")) {
      void refreshAssigned()
    }
    previousSelectedId.current = detail.state.selectedId
  }, [detail.state.selectedId, refreshAssigned, workViewType])

  function changeView(value: string) {
    setView(value)
  }

  async function retryCollection() {
    if ((workViewType === "assigned" || workViewType === "unassigned") && workView.meta.error) {
      await refreshAssigned()
      return
    }
    const retries = [retryActiveRequests()]
    if (loadsArchived) retries.push(retryArchivedRequests())
    await Promise.all(retries)
  }

  return {
    state: { detailOpen: detail.state.isOpen, selectedRequest: detail.state.selectedItem },
    actions: { changeView, closeDetail, selectRequest, retryCollection, retryCategories, resetFilters: filters.reset, changeWorkView: workView.actions.changeView },
    meta: {
      filters,
      workView: workViewType,
      workViewRequests: workView.state.visibleRequests,
      isFiltered: canResetResultFilters,
      emptyHidden: allRequests.length > 0 && !canResetResultFilters ? { title: "No open requests", onShowAll: filters.showAll } : undefined,
      assigneeIndex: workView.state.assigneeIndex,
      canResetResultFilters,
      activeView,
      isLandscape,
      collectionError: workView.meta.error ?? activeError ?? (loadsArchived ? archivedError : null),
      collectionErrorTitle: workView.meta.error ? (workViewType === "assigned" ? "Couldn't load your assigned requests" : "Couldn't load request assignments") : "Couldn't load requests",
      categoriesError,
      isLoading: isLoadingActive || isLoadingCategories || (loadsArchived && isLoadingArchived) || workView.meta.isLoading,
      isLoadingArchived: loadsArchived && isInitialLoadingArchived,
      isInitialLoading,
    },
  }
}
