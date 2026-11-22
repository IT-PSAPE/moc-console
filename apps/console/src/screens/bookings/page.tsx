import { Input } from "@moc/ui/components/form/input";
import { Page } from "@moc/ui/components/layout/page";
import { Drawer } from "@moc/ui/components/overlays/drawer";
import { SegmentedControl } from "@moc/ui/components/controls/segmented-control";
import { Calendar, ListChecks as TaskList, Columns as ViewColumns3, List, MagnifyingGlass as Search, FunnelSimple as FilterList } from '@moc/ui/icons';
import type { ChangeEvent } from "react";
import { BookingFilterDrawer } from "@/features/equipment/booking-filter-drawer";
import { BookingListView } from "@/features/equipment/booking-list";
import { BookingCalendarView } from "@/features/equipment/booking-calendar";
import { BookingKanbanView } from "@/features/equipment/booking-kanban";
import { CollectionEmptyState } from "@/components/feedback/collection-empty-state";
import { AttentionScopeControl } from "@/features/schedule/attention-scope-control";
import { useBookingsScreen } from "./use-bookings-screen";
import { SplitPanel } from "@moc/ui/components/layout/split-panel";
import { BookingPanelContent } from "@/features/equipment/booking-drawer";
import { CollectionToolbar } from "@moc/ui/components/layout/collection-toolbar";
import { ResourceLoadError } from "@/components/feedback/resource-load-error";

export function BookingsScreen() {
  const { state, actions, meta } = useBookingsScreen();
  const { filters, activeView, isLandscape } = meta;
  const CollectionContent = activeView === "kanban" ? Page.CollectionContent : Page.Content;
  const visibleBookings = filters.filtered;

  function handleSearch(event: ChangeEvent<HTMLInputElement>) {
    filters.setSearch(event.target.value);
  }

  return (
    <SplitPanel open={state.detailOpen} onOpenChange={actions.closeDetail} detailLabel="Booking details">
      <SplitPanel.Primary>
      <Page>
      <Page.Header>
        <Page.Heading>
          <Page.Title>Equipment bookings</Page.Title>
        </Page.Heading>
        <Page.Controls>
          <Input aria-label="Search equipment bookings" name="booking-search" autoComplete="off" icon={<Search />} placeholder="Search equipment bookings…" value={filters.filters.search} onChange={handleSearch} />
          <Drawer mobileSide="bottom" defaultSnapPoint={1}>
            <Drawer.Trigger>
              <CollectionToolbar.FilterButton icon={<FilterList />} count={filters.activeFilterCount} aria-label="Filter bookings">Filter</CollectionToolbar.FilterButton>
            </Drawer.Trigger>
            <BookingFilterDrawer filters={filters} />
          </Drawer>
        </Page.Controls>
      </Page.Header>

      <CollectionToolbar className="flex-wrap">
          <CollectionToolbar.Views>
            <SegmentedControl value={activeView} onValueChange={actions.changeView} fill={isLandscape}>
              <CollectionToolbar.ViewItem value="list" icon={<List />}>List</CollectionToolbar.ViewItem>
              <CollectionToolbar.ViewItem value="kanban" icon={<ViewColumns3 />} hide={isLandscape}>Board</CollectionToolbar.ViewItem>
              <CollectionToolbar.ViewItem value="calendar" icon={<Calendar />}>Calendar</CollectionToolbar.ViewItem>
            </SegmentedControl>
          </CollectionToolbar.Views>
          <AttentionScopeControl value={filters.filters.scope} onValueChange={filters.setScope} fill={isLandscape} />
      </CollectionToolbar>

      <CollectionContent className="flex flex-col gap-4">
        {meta.isInitialLoading ? <Page.ContentLoading /> : meta.error ? <ResourceLoadError title="Couldn't load equipment bookings" error={meta.error} onRetry={actions.retry} /> : <>
          {visibleBookings.length === 0 && <CollectionEmptyState
            icon={<TaskList />}
            title="No bookings yet"
            filteredTitle="No bookings match your filters"
            isFiltered={meta.isFiltered}
            onReset={filters.hasResultFilters ? filters.reset : undefined}
            hidden={meta.emptyHidden}
          />}
          {activeView === "list" && visibleBookings.length > 0 && <BookingListView bookings={visibleBookings} onSelect={actions.selectBooking} />}
          {activeView === "kanban" && <BookingKanbanView bookings={visibleBookings} />}
          {activeView === "calendar" && <BookingCalendarView bookings={visibleBookings} />}
        </>}
      </CollectionContent>
      </Page>
      </SplitPanel.Primary>
      <SplitPanel.ResizeHandle />
      <SplitPanel.Detail>
        {state.selectedBooking ? <BookingPanelContent booking={state.selectedBooking} open={state.detailOpen} onClose={actions.closeDetail} /> : <SplitPanel.Pending aria-label="Close booking" />}
      </SplitPanel.Detail>
    </SplitPanel>
  );
}
