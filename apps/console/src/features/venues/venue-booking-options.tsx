import type { ChangeEvent } from "react";
import { Button } from "@moc/ui/components/controls/button";
import { ListBoardControl } from "@moc/ui/components/controls/list-board-control";
import { Notification } from "@moc/ui/components/feedback/notification";
import { Checkbox } from "@moc/ui/components/form/checkbox";
import { ManagedOptionPicker } from "@moc/ui/components/form/managed-option-picker";
import { CollectionOptions } from "@moc/ui/components/overlays/collection-options";
import type { Venue, VenueBookingPhase, VenueEvent } from "@moc/types/venues";
import { venueBookingPhaseGroups } from "@moc/types/venues";
import { CollectionDateRangeGroup } from "@/features/collection-date-range-group";
import { CollectionSortGroup, type SortItem } from "@/features/collection-sort-group";
import { AttentionScopeGroup } from "@/features/schedule/attention-scope-group";
import type { SortField, useVenueBookingFilters } from "./use-venue-booking-filters";

function venueKey(venue: Venue) { return venue.id }
function venueLabel(venue: Venue) { return venue.name }
function venueIsActive(venue: Venue) { return venue.active }
function eventKey(event: VenueEvent) { return event.id }
function eventLabel(event: VenueEvent) { return event.name }
function eventIsActive(event: VenueEvent) { return event.active }

type VenueBookingOptionsProps = {
  filters: ReturnType<typeof useVenueBookingFilters>;
  view: string;
  onViewChange: (value: string) => void;
};

const sortItems: SortItem<SortField>[] = [
  { value: "startsAt-asc", label: "Booking time, earliest first" },
  { value: "startsAt-desc", label: "Booking time, latest first" },
  { value: "createdAt-desc", label: "Created, newest first" },
  { value: "createdAt-asc", label: "Created, oldest first" },
  { value: "title-asc", label: "Title, A to Z" },
  { value: "title-desc", label: "Title, Z to A" },
  { value: "venueName-asc", label: "Venue, A to Z" },
  { value: "venueName-desc", label: "Venue, Z to A" },
];

export function VenueBookingOptions({ filters, view, onViewChange }: VenueBookingOptionsProps) {
  const { filters: state, applied, togglePhase, setScope, setDateStart, setDateEnd, setVenueId, setEventId, setSort, reset, hasActiveFilters, options } = filters;

  function handlePhaseChange(event: ChangeEvent<HTMLInputElement>) {
    togglePhase(event.target.value as VenueBookingPhase);
  }

  function handleVenueChange(venue: Venue | null) {
    setVenueId(venue?.id ?? null);
  }

  function handleEventChange(event: VenueEvent | null) {
    setEventId(event?.id ?? null);
  }

  function retryVenues() {
    void options.venues.load(true);
  }

  function retryEvents() {
    void options.events.load(true);
  }

  function renderPhase(group: (typeof venueBookingPhaseGroups)[number]) {
    return <Checkbox key={group.key} checked={state.phases.has(group.key)} value={group.key} onChange={handlePhaseChange}>{group.label}</Checkbox>;
  }

  return (
    <CollectionOptions.Root hasChanges={hasActiveFilters} onReset={reset}>
      <CollectionOptions.Button aria-label="Venue booking options" count={applied.length} />
      <CollectionOptions.Panel>
        <CollectionOptions.Group label="View"><ListBoardControl value={view} onValueChange={onViewChange} /></CollectionOptions.Group>
        <AttentionScopeGroup value={state.scope} onValueChange={setScope} />
        <CollectionOptions.Group label="Status">
          <CollectionOptions.Grid>{venueBookingPhaseGroups.map(renderPhase)}</CollectionOptions.Grid>
        </CollectionOptions.Group>
        <CollectionOptions.Group label="Venue">
          <ManagedOptionPicker.Root key={`venues-${options.workspaceId ?? "none"}`} options={options.venues.options} value={state.venueId} onValueChange={handleVenueChange} getOptionKey={venueKey} getOptionLabel={venueLabel} getOptionActive={venueIsActive} onCreate={options.venues.canManage ? options.venues.create : undefined} onRename={options.venues.canManage ? options.venues.rename : undefined} onActiveChange={options.venues.canManage ? options.venues.changeActive : undefined} disabled={options.venues.isLoading} label="Venue" placeholder="All venues">
            <ManagedOptionPicker.Field className="w-full" />
            <ManagedOptionPicker.Content />
          </ManagedOptionPicker.Root>
          {options.venues.error && <Notification title="Couldn't load venues" description={options.venues.error.message} variant="error" action={<Button variant="secondary" size="sm" onClick={retryVenues} disabled={options.venues.isLoading}>Retry</Button>} />}
        </CollectionOptions.Group>
        <CollectionOptions.Group label="Event type">
          <ManagedOptionPicker.Root key={`events-${options.workspaceId ?? "none"}`} options={options.events.options} value={state.eventId} onValueChange={handleEventChange} getOptionKey={eventKey} getOptionLabel={eventLabel} getOptionActive={eventIsActive} onCreate={options.events.canManage ? options.events.create : undefined} onRename={options.events.canManage ? options.events.rename : undefined} onActiveChange={options.events.canManage ? options.events.changeActive : undefined} disabled={options.events.isLoading} label="Event type" placeholder="All event types">
            <ManagedOptionPicker.Field className="w-full" />
            <ManagedOptionPicker.Content />
          </ManagedOptionPicker.Root>
          {options.events.error && <Notification title="Couldn't load event types" description={options.events.error.message} variant="error" action={<Button variant="secondary" size="sm" onClick={retryEvents} disabled={options.events.isLoading}>Retry</Button>} />}
        </CollectionOptions.Group>
        <CollectionDateRangeGroup label="Booking date" name="venue-booking" value={state.dateRange} onStartChange={setDateStart} onEndChange={setDateEnd} />
        <CollectionSortGroup name="venue-booking-sort" items={sortItems} field={state.sortField} direction={state.sortDirection} onSortChange={setSort} />
      </CollectionOptions.Panel>
    </CollectionOptions.Root>
  );
}
