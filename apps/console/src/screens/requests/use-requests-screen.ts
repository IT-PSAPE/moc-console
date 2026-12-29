import { useEffect } from "react"
import { useRequestFilters } from "@/features/requests/use-request-filters"
import { useRequests } from "@/features/requests/request-provider"
import { useViewQuery } from "@/hooks/use-view-query"
import type { Request } from "@moc/types/requests"
import { useListDetailSelection } from "@/hooks/use-list-detail-selection"
import { useRequestWorkView } from "@/features/requests/use-request-work-view"
import { useSearchParams } from "react-router-dom"
import { fetchRequestById } from "@/data/fetch-requests"
import { useWorkspaceDetail } from "@/hooks/use-workspace-detail"
import { useWorkspace } from "@/lib/workspace-context"
import { useRequestTrackingLookup } from "@/features/requests/use-request-tracking-lookup"

const requestViews = ["list", "kanban"] as const

export function useRequestsScreen() {
  const [view, setView] = useViewQuery(requestViews, "list", "view", true)
  const [searchParams, setSearchParams] = useSearchParams()
  const { currentWorkspaceId, role } = useWorkspace()
  const {
    state: { allRequests, requestCategories, isInitialLoadingActive, isInitialLoadingArchived, isInitialLoadingCategories, activeError, archivedError, categoriesError },
    actions: { loadActiveRequests, loadArchivedRequests, retryActiveRequests, retryArchivedRequests, retryCategories },
  } = useRequests()
  const filters = useRequestFilters(allRequests, requestCategories)
  const lookup = useRequestTrackingLookup(filters.filters.search)
  const activeView = lookup.isTrackingQuery ? "list" : view
  const { includesArchived } = filters
  const loadsArchived = includesArchived
  const workView = useRequestWorkView(filters.filtered)
  const isInitialLoading = isInitialLoadingActive || isInitialLoadingCategories || workView.meta.isInitialLoading
  const selectedId = searchParams.get("selected")
  const selectedLookup = lookup.request?.id === selectedId ? lookup.request : null
  const needsDetail = activeView === "list" && selectedId && !selectedLookup && !isInitialLoadingActive
    && !allRequests.some((request) => request.id === selectedId)
  const fallback = useWorkspaceDetail({
    fetcher: fetchRequestById,
    id: needsDetail ? selectedId : undefined,
    workspaceId: role?.can_read === true ? currentWorkspaceId : null,
    resource: "requests",
    collectionResource: "requests:active",
  })
  const fallbackRequest = selectedLookup ?? fallback.data
  const detail = useListDetailSelection<Request>(fallbackRequest ? [fallbackRequest, ...allRequests] : allRequests, { isLoading: isInitialLoading || fallback.isLoading })
  const { close: closeDetail, select: selectListRequest } = detail.actions
  const workViewType = workView.meta.view
  const canResetResultFilters = filters.hasActiveFilters || Boolean(filters.filters.search.trim()) || workViewType !== "all"

  function clearWorkView() { workView.actions.changeView("all") }

  const scopeLabel = workView.meta.options.find(({ value }) => value === workViewType)?.label
  const applied = workViewType !== "all" && scopeLabel ? [{ label: scopeLabel, onRemove: clearWorkView }, ...filters.applied] : filters.applied

  useEffect(() => {
    void loadActiveRequests()
  }, [loadActiveRequests])

  useEffect(() => {
    if (loadsArchived) void loadArchivedRequests()
  }, [loadsArchived, loadArchivedRequests])

  useEffect(() => {
    if (activeView !== "list") closeDetail()
  }, [activeView, closeDetail])

  function changeView(value: string) {
    if (lookup.isTrackingQuery && value === "kanban") {
      filters.clearPrivateSearch()
      const params = new URLSearchParams(searchParams)
      params.delete("q")
      params.set("view", value)
      setSearchParams(params, { replace: true })
      return
    }
    setView(value)
  }

  function selectTrackingResult(request: Request): void {
    const params = new URLSearchParams(searchParams)
    params.delete("view")
    params.set("selected", request.id)
    setSearchParams(params)
  }

  async function retryCollection() {
    if (lookup.isTrackingQuery) {
      lookup.retry()
      return
    }
    if (workView.meta.error) {
      await workView.actions.retry()
      return
    }
    const retries = [retryActiveRequests()]
    if (loadsArchived) retries.push(retryArchivedRequests())
    await Promise.all(retries)
  }

  return {
    state: { detailOpen: detail.state.isOpen || Boolean(fallback.error), selectedRequest: detail.state.selectedItem, detailError: fallback.error },
    actions: { changeView, closeDetail, selectRequest: activeView === view ? selectListRequest : selectTrackingResult, retryCollection, retryCategories, resetFilters: filters.reset, changeWorkView: workView.actions.changeView },
    meta: {
      filters,
      applied,
      workView: workViewType,
      workViewOptions: workView.meta.options,
      workViewRequests: lookup.isTrackingQuery ? (lookup.request ? [lookup.request] : []) : workView.state.visibleRequests,
      retryDetail: fallback.retry,
      isFiltered: !lookup.isTrackingQuery && canResetResultFilters,
      emptyTitle: lookup.isTrackingQuery ? lookup.message : "No requests found",
      emptyHidden: !lookup.isTrackingQuery && allRequests.length > 0 && !canResetResultFilters ? { title: "No open requests", onShowAll: filters.showAll } : undefined,
      assigneeIndex: workView.state.assigneeIndex,
      assigneeIndexError: workView.meta.indexError,
      isFetchingAssignees: workView.meta.isFetching,
      retryAssignees: workView.actions.retry,
      canResetResultFilters,
      activeView,
      collectionError: lookup.isTrackingQuery ? lookup.error : workView.meta.error ?? activeError ?? (loadsArchived ? archivedError : null),
      collectionErrorTitle: lookup.isTrackingQuery ? "Couldn't look up the tracking code" : workView.meta.error ? (workViewType === "assigned" ? "Couldn't load your assigned requests" : "Couldn't load request assignments") : "Couldn't load requests",
      categoriesError,
      isLoadingArchived: !lookup.isTrackingQuery && loadsArchived && isInitialLoadingArchived,
      isInitialLoading: !lookup.isTrackingQuery && isInitialLoading,
    },
  }
}
