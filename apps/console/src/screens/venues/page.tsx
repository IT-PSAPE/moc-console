import type { ChangeEvent } from "react";
import { MapPin, MagnifyingGlass as Search, FunnelSimple as FilterList } from '@moc/ui/icons';
import { VenueBookingKanbanView } from "@/features/venues/venue-booking-kanban";
import { VenueBookingListView } from "@/features/venues/venue-booking-list";
import { VenueBookingFilterDrawer } from "@/features/venues/venue-booking-filter-drawer";
import { VenueBookingPanelContent } from "@/features/venues/venue-booking-drawer";
import { Page } from "@moc/ui/components/layout/page";
import { Input } from "@moc/ui/components/form/input";
import { CollectionEmptyState } from "@/components/feedback/collection-empty-state";
import { Drawer } from "@moc/ui/components/overlays/drawer";
import { SplitPanel } from "@moc/ui/components/layout/split-panel";
import { CollectionToolbar } from "@moc/ui/components/layout/collection-toolbar";
import { AttentionScopeControl } from "@/features/schedule/attention-scope-control";
import { useVenueBookingsScreen } from "./use-venue-bookings-screen";
import { ResourceLoadError } from "@/components/feedback/resource-load-error";

export function VenueBookingsScreen() {
  const { state, actions, meta } = useVenueBookingsScreen();
  const { filters, activeView, isLandscape } = meta;
  const CollectionContent = activeView === "kanban" ? Page.CollectionContent : Page.Content;
  const visibleBookings = filters.filtered;
  const isEmpty = visibleBookings.length === 0;

  function handleSearch(event: ChangeEvent<HTMLInputElement>) {
    filters.setSearch(event.target.value)
  }

  return (
    <SplitPanel open={state.detailOpen} onOpenChange={actions.closeDetail} detailLabel="Booking details">
      <SplitPanel.Primary>
      <Page>
      <Page.Header>
        <Page.Heading>
          <Page.Title>Venue bookings</Page.Title>
        </Page.Heading>
        <Page.Controls>
          <Input aria-label="Search venue bookings" name="venue-booking-search" autoComplete="off" icon={<Search />} placeholder="Search venue bookings…" value={filters.filters.search} onChange={handleSearch} />
          <Drawer mobileSide="bottom">
            <Drawer.Trigger>
              <CollectionToolbar.FilterButton icon={<FilterList />} count={filters.activeFilterCount} aria-label="Filter venue bookings">Filter</CollectionToolbar.FilterButton>
            </Drawer.Trigger>
            <VenueBookingFilterDrawer filters={filters} />
          </Drawer>
        </Page.Controls>
      </Page.Header>

      <CollectionToolbar className="flex-wrap">
        <CollectionToolbar.ListBoard value={activeView} onValueChange={actions.changeView} />
        <AttentionScopeControl value={filters.filters.scope} onValueChange={filters.setScope} fill={isLandscape} />
      </CollectionToolbar>

      <CollectionContent>
      {meta.isInitialLoading ? <Page.CollectionLoading label="Loading venue bookings" /> : meta.error ? <ResourceLoadError title="Couldn't load venue bookings" error={meta.error} onRetry={actions.retry} /> : <>
        {isEmpty && <CollectionEmptyState
          icon={<MapPin />}
          title="No venue bookings yet"
          filteredTitle="No venue bookings match your filters"
          isFiltered={meta.isFiltered}
          onReset={filters.hasResultFilters ? filters.reset : undefined}
          hidden={meta.emptyHidden}
        />}
        {activeView === "list" && visibleBookings.length > 0 && <VenueBookingListView bookings={visibleBookings} onSelect={actions.selectBooking} />}
        {activeView === "kanban" && <VenueBookingKanbanView bookings={visibleBookings} />}
      </>}
      </CollectionContent>
      </Page>
      </SplitPanel.Primary>
      <SplitPanel.ResizeHandle />
      <SplitPanel.Detail>
        {state.selectedBooking ? <VenueBookingPanelContent booking={state.selectedBooking} open={state.detailOpen} onClose={actions.closeDetail} /> : <SplitPanel.Pending aria-label="Close booking" />}
      </SplitPanel.Detail>
    </SplitPanel>
  );
}
