import type { ChangeEvent } from "react";
import { MapPin, MagnifyingGlass as Search } from '@moc/ui/icons';
import { VenueBookingKanbanView } from "@/features/venues/venue-booking-kanban";
import { VenueBookingListView } from "@/features/venues/venue-booking-list";
import { VenueBookingPanelContent } from "@/features/venues/venue-booking-drawer";
import { Page } from "@moc/ui/components/layout/page";
import { Input } from "@moc/ui/components/form/input";
import { CollectionEmptyState } from "@/components/feedback/collection-empty-state";
import { SplitPanel } from "@moc/ui/components/layout/split-panel";
import { useVenueBookingsScreen } from "./use-venue-bookings-screen";
import { VenueBookingOptions } from "@/features/venues/venue-booking-options";
import { AppliedFilters } from "@moc/ui/components/layout/applied-filters";
import { ResourceLoadError } from "@/components/feedback/resource-load-error";

export function VenueBookingsScreen() {
  const { state, actions, meta } = useVenueBookingsScreen();
  const { filters, activeView } = meta;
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
          <VenueBookingOptions filters={filters} view={activeView} onViewChange={actions.changeView} />
        </Page.Controls>
      </Page.Header>

      <AppliedFilters filters={filters.applied} />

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
        {activeView === "kanban" && visibleBookings.length > 0 && <VenueBookingKanbanView bookings={visibleBookings} />}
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
