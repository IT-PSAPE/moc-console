import { RequestCalendarView } from "@/features/requests/request-calendar";
import { RequestKanbanView } from "@/features/requests/request-kanban";
import { RequestListView } from "@/features/requests/request-list";
import { SegmentedControl } from "@moc/ui/components/controls/segmented-control";
import { Page } from "@moc/ui/components/layout/page";
import { Input } from "@moc/ui/components/form/input";
import { Calendar, Columns as ViewColumns3, Archive as DrawerIcon, List, MagnifyingGlass as Search, FunnelSimple as FilterList } from '@moc/ui/icons';
import type { ChangeEvent } from "react";
import { CollectionEmptyState } from "@/components/feedback/collection-empty-state";
import { LoadingSpinner } from "@moc/ui/components/feedback/spinner";
import { Drawer } from "@moc/ui/components/overlays/drawer";
import { RequestFilterDrawer } from "@/features/requests/request-filter-drawer";
import { RequestAssigneeIndexContext } from "@/features/requests/request-assignee-index-context";
import { requestWorkViewOptions } from "@/features/requests/request-work-view";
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

  function renderScope(option: (typeof requestWorkViewOptions)[number]) {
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
          <Input aria-label="Search requests" name="request-search" autoComplete="off" icon={<Search />} placeholder="Search requests…" value={filters.filters.search} onChange={handleSearch} />
          <Drawer mobileSide="bottom" defaultSnapPoint={1}>
            <Drawer.Trigger>
              <CollectionToolbar.FilterButton icon={<FilterList />} count={filters.activeFilterCount} aria-label="Filter requests">Filter</CollectionToolbar.FilterButton>
            </Drawer.Trigger>
            <RequestFilterDrawer filters={filters} workView={meta.workView} onReset={actions.resetFilters} />
          </Drawer>
        </Page.Controls>
      </Page.Header>

      <CollectionToolbar className="flex-wrap">
        <CollectionToolbar.Views>
          <SegmentedControl value={activeView} onValueChange={actions.changeView} fill={isLandscape} >
            <CollectionToolbar.ViewItem value="list" icon={<List />}>List</CollectionToolbar.ViewItem>
            <CollectionToolbar.ViewItem value="kanban" icon={<ViewColumns3 />} hide={isLandscape}>Kanban</CollectionToolbar.ViewItem>
            <CollectionToolbar.ViewItem value="calendar" icon={<Calendar />}>Calendar</CollectionToolbar.ViewItem>
          </SegmentedControl>
        </CollectionToolbar.Views>
        <CollectionToolbar.Views className="ml-auto">
          <SegmentedControl aria-label="Request scope" value={meta.workView} onValueChange={actions.changeWorkView} fill={isLandscape} className="portrait:[&>button]:px-2">
            {requestWorkViewOptions.map(renderScope)}
          </SegmentedControl>
        </CollectionToolbar.Views>
      </CollectionToolbar>

      {meta.categoriesError && !meta.collectionError && <RetryNotification title="Couldn't load request types" description={meta.categoriesError.message} onRetry={actions.retryCategories} />}

      <CollectionContent>
      {meta.isInitialLoading ? <Page.ContentLoading /> : meta.collectionError ? <ResourceLoadError title={meta.collectionErrorTitle} error={meta.collectionError} onRetry={actions.retryCollection} /> : <>
        {meta.isLoadingArchived && <LoadingSpinner className="py-8" />}
        {!meta.isLoadingArchived && visibleRequests.length === 0 && <CollectionEmptyState
          icon={<DrawerIcon />}
          title={meta.emptyTitle}
          description="Requests submitted to this workspace appear here."
          filteredTitle="No requests match your filters"
          isFiltered={meta.isFiltered}
          onReset={meta.canResetResultFilters ? actions.resetFilters : undefined}
        />}
        {activeView === "list" && visibleRequests.length > 0 && <RequestListView requests={visibleRequests} onSelect={actions.selectRequest} />}
        {activeView === "kanban" && <RequestKanbanView requests={visibleRequests} />}
        {activeView === "calendar" && <RequestCalendarView requests={visibleRequests} />}
      </>}
      </CollectionContent>
      </Page>
      </SplitPanel.Primary>
      <SplitPanel.ResizeHandle />
      <SplitPanel.Detail>
        {state.selectedRequest ? <RequestPanelContent request={state.selectedRequest} open={state.detailOpen} onClose={actions.closeDetail} /> : <SplitPanel.Pending aria-label="Close request" />}
      </SplitPanel.Detail>
    </SplitPanel>
    </RequestAssigneeIndexContext.Provider>
  );
}
