import type { ChangeEvent } from "react";
import { ListBoardControl } from "@moc/ui/components/controls/list-board-control";
import { Checkbox } from "@moc/ui/components/form/checkbox";
import { CollectionOptions } from "@moc/ui/components/overlays/collection-options";
import { bookingStatusLabel } from "@moc/types/equipment";
import type { BookingStatus } from "@moc/types/equipment";
import { CollectionSortGroup, type SortItem } from "@/features/collection-sort-group";
import { AttentionScopeGroup } from "@/features/schedule/attention-scope-group";
import type { BookingSortField, useBookingFilters } from "./use-booking-filters";

type BookingOptionsProps = {
  filters: ReturnType<typeof useBookingFilters>;
  view: string;
  onViewChange: (value: string) => void;
};

const statusEntries = Object.entries(bookingStatusLabel) as [BookingStatus, string][];
const sortItems: SortItem<BookingSortField>[] = [
  { value: "nextTime-asc", label: "Next due, soonest first" },
  { value: "nextTime-desc", label: "Next due, latest first" },
  { value: "checkedOutDate-asc", label: "Planned checkout, earliest first" },
  { value: "checkedOutDate-desc", label: "Planned checkout, latest first" },
  { value: "expectedReturnAt-asc", label: "Expected return, earliest first" },
  { value: "expectedReturnAt-desc", label: "Expected return, latest first" },
  { value: "title-asc", label: "Title, A to Z" },
  { value: "title-desc", label: "Title, Z to A" },
  { value: "bookedBy-asc", label: "Booked by, A to Z" },
  { value: "bookedBy-desc", label: "Booked by, Z to A" },
];

export function BookingOptions({ filters, view, onViewChange }: BookingOptionsProps) {
  const { filters: state, applied, hasActiveFilters, toggleStatus, setScope, setSort, reset } = filters;

  function handleStatusChange(event: ChangeEvent<HTMLInputElement>) {
    toggleStatus(event.target.value as BookingStatus);
  }

  function renderStatus([status, label]: (typeof statusEntries)[number]) {
    return <Checkbox key={status} checked={state.statuses.has(status)} value={status} onChange={handleStatusChange}>{label}</Checkbox>;
  }

  return (
    <CollectionOptions.Root hasChanges={hasActiveFilters} onReset={reset}>
      <CollectionOptions.Button aria-label="Booking options" count={applied.length} />
      <CollectionOptions.Panel>
        <CollectionOptions.Group label="View"><ListBoardControl value={view} onValueChange={onViewChange} /></CollectionOptions.Group>
        <AttentionScopeGroup value={state.scope} onValueChange={setScope} />
        <CollectionOptions.Group label="Status">
          <CollectionOptions.Grid>{statusEntries.map(renderStatus)}</CollectionOptions.Grid>
        </CollectionOptions.Group>
        <CollectionSortGroup name="booking-sort" items={sortItems} field={state.sortField} direction={state.sortDirection} onSortChange={setSort} />
      </CollectionOptions.Panel>
    </CollectionOptions.Root>
  );
}
