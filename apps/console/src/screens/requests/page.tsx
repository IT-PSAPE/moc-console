import { RequestKanbanView } from "@/features/requests/request-kanban";
import { RequestListView } from "@/features/requests/request-list";
import { SegmentedControl } from "@moc/ui/components/controls/segmented-control";
import { Page } from "@moc/ui/components/layout/page";
import { Input } from "@moc/ui/components/form/input";
import { Archive as DrawerIcon, MagnifyingGlass as Search, FunnelSimple as FilterList } from '@moc/ui/icons';
import type { ChangeEvent } from "react";
import { CollectionEmptyState } from "@/components/feedback/collection-empty-state";
import { LoadingSpinner } from "@moc/ui/components/feedback/spinner";
import { Drawer } from "@moc/ui/components/overlays/drawer";
import { RequestFilterDrawer } from "@/features/requests/request-filter-drawer";
import { RequestAssigneeIndexContext } from "@/features/requests/request-assignee-index-context";
import type { RequestWorkViewOption } from "@/features/requests/request-work-view";
import { useRequestsScreen } from "./use-requests-screen";
import { SplitPanel } from "@moc/ui/components/layout/split-panel";
import { RequestPanelContent } from "@/features/requests/request-drawer";
import { CollectionToolbar } from "@moc/ui/components/layout/collection-toolbar";
import { ResourceLoadError } from "@/components/feedback/resource-load-error";
import { RetryNotification } from "@moc/ui/components/feedback/retry-notification";

export function RequestsScreen() {
  const { state, actions, meta } = useRequestsScreen();
  const { filters, activeView, isLandscape } = meta;
  const CollectionContent = activeView === "kanban" ? Page.CollectionContent : Page.Content;
  const visibleRequests = meta.workViewRequests;

  function handleSearch(event: ChangeEvent<HTMLInputElement>) {
    filters.setSearch(event.target.value)
  }

  function renderScope(option: RequestWorkViewOption) {
    return <SegmentedControl.Item key={option.value} value={option.value}>{option.label}</SegmentedControl.Item>
  }

  return (
    <RequestAssigneeIndexContext.Provider value={meta.assigneeIndex}>
    <SplitPanel open={state.detailOpen} onOpenChange={actions.closeDetail} detailLabel="Request details">
      <SplitPanel.Primary>
      <Page>
      <Page.Header>
        <Page.Heading>
          <Page.Title>Requests</Page.Title>
        </Page.Heading>
        <Page.Controls>
          <Input aria-label="Search requests" name="request-search" autoComplete="off" autoCorrect="off" spellCheck={false} icon={<Search />} placeholder="Search title or code…" value={filters.filters.search} onChange={handleSearch} />
          <Drawer mobileSide="bottom">
            <Drawer.Trigger>
              <CollectionToolbar.FilterButton icon={<FilterList />} count={filters.activeFilterCount} aria-label="Filter requests">Filter</CollectionToolbar.FilterButton>
            </Drawer.Trigger>
            <RequestFilterDrawer filters={filters} workView={meta.workView} onReset={actions.resetFilters} />
          </Drawer>
        </Page.Controls>
      </Page.Header>

      <CollectionToolbar className="flex-wrap">
        <CollectionToolbar.ListBoard value={activeView} onValueChange={actions.changeView} />
        <CollectionToolbar.Views className="ml-auto">
          <SegmentedControl aria-label="Request scope" value={meta.workView} onValueChange={actions.changeWorkView} fill={isLandscape} className="portrait:[&>button]:px-2">
            {meta.workViewOptions.map(renderScope)}
          </SegmentedControl>
        </CollectionToolbar.Views>
      </CollectionToolbar>

      {meta.categoriesError && !meta.collectionError && <RetryNotification title="Couldn't load request types" description={meta.categoriesError.message} onRetry={actions.retryCategories} />}
      {meta.assigneeIndexError && !meta.collectionError && <RetryNotification title="Couldn't load request assignments" description={meta.assigneeIndexError.message} isRetrying={meta.isFetchingAssignees} onRetry={meta.retryAssignees} />}

      <CollectionContent>
      {meta.isInitialLoading ? <Page.CollectionLoading label="Loading requests" /> : meta.collectionError ? <ResourceLoadError title={meta.collectionErrorTitle} error={meta.collectionError} onRetry={actions.retryCollection} /> : <>
        {meta.isLoadingArchived && <LoadingSpinner className="py-8" />}
        {!meta.isLoadingArchived && visibleRequests.length === 0 && <CollectionEmptyState
          icon={<DrawerIcon />}
          title={meta.emptyTitle}
          filteredTitle="No requests match your filters"
          isFiltered={meta.isFiltered}
          onReset={meta.canResetResultFilters ? actions.resetFilters : undefined}
          hidden={meta.emptyHidden}
        />}
        {activeView === "list" && visibleRequests.length > 0 && <RequestListView requests={visibleRequests} onSelect={actions.selectRequest} />}
        {activeView === "kanban" && <RequestKanbanView requests={visibleRequests} />}
      </>}
      </CollectionContent>
      </Page>
      </SplitPanel.Primary>
      <SplitPanel.ResizeHandle />
      <SplitPanel.Detail>
        {state.selectedRequest ? <RequestPanelContent request={state.selectedRequest} open={state.detailOpen} onClose={actions.closeDetail} /> : state.detailError ? <>
          <SplitPanel.Header><SplitPanel.Close aria-label="Close request" size="sm" /></SplitPanel.Header>
          <SplitPanel.Content><ResourceLoadError title="Couldn't load request" error={state.detailError} onRetry={meta.retryDetail} /></SplitPanel.Content>
        </> : <SplitPanel.Pending aria-label="Close request" />}
      </SplitPanel.Detail>
    </SplitPanel>
    </RequestAssigneeIndexContext.Provider>
  );
}
