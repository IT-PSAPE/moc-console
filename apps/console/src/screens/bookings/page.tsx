import { Input } from "@moc/ui/components/form/input";
import { Page } from "@moc/ui/components/layout/page";
import { ListChecks as TaskList, MagnifyingGlass as Search } from '@moc/ui/icons';
import type { ChangeEvent } from "react";
import { BookingListView } from "@/features/equipment/booking-list";
import { BookingKanbanView } from "@/features/equipment/booking-kanban";
import { CollectionEmptyState } from "@/components/feedback/collection-empty-state";
import { useBookingsScreen } from "./use-bookings-screen";
import { SplitPanel } from "@moc/ui/components/layout/split-panel";
import { BookingPanelContent } from "@/features/equipment/booking-drawer";
import { BookingOptions } from "@/features/equipment/booking-options";
import { AppliedFilters } from "@moc/ui/components/layout/applied-filters";
import { ResourceLoadError } from "@/components/feedback/resource-load-error";

export function BookingsScreen() {
  const { state, actions, meta } = useBookingsScreen();
  const { filters, activeView } = meta;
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
          <BookingOptions filters={filters} view={activeView} onViewChange={actions.changeView} />
        </Page.Controls>
      </Page.Header>

      <AppliedFilters filters={filters.applied} />

      <CollectionContent className="flex flex-col gap-4">
        {meta.isInitialLoading ? <Page.CollectionLoading label="Loading equipment bookings" /> : meta.error ? <ResourceLoadError title="Couldn't load equipment bookings" error={meta.error} onRetry={actions.retry} /> : <>
          {visibleBookings.length === 0 && <CollectionEmptyState
            icon={<TaskList />}
            title="No bookings yet"
            filteredTitle="No bookings match your filters"
            isFiltered={meta.isFiltered}
            onReset={filters.hasResultFilters ? filters.reset : undefined}
            hidden={meta.emptyHidden}
          />}
          {activeView === "list" && visibleBookings.length > 0 && <BookingListView bookings={visibleBookings} onSelect={actions.selectBooking} />}
          {activeView === "kanban" && visibleBookings.length > 0 && <BookingKanbanView bookings={visibleBookings} />}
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
