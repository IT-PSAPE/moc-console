import { useMemo } from "react";
import type { VenueBooking, VenueBookingPhase } from "@moc/types/venues";
import { deriveVenueBookingPhase, deriveVenueBookingSeriesPhase, venueBookingPhaseColor, venueBookingPhaseGroups } from "@moc/types/venues";
import type { CalendarEvent } from "@moc/ui/components/display/calendar";
import { areSetsEqual } from "@/utils/sets";
import { attentionScopeKey, readAttentionScope, writeAttentionScope, type AttentionScope } from "@/features/schedule/attention-scope";
import { getVenueApprovalAttention } from "@/features/schedule/work-attention";
import { readFilterDateRange, readFilterSet, readFilterSort, toggleFilterChange, useCollectionFilterQuery, writeFilterSort } from "@/hooks/use-collection-filter-query";
import { useVenueBookings } from "./venue-bookings-provider";
import { venueBookingOverlapsDateRange, venueBookingWindowOverlapsDateRange } from "./venue-booking-date-range";
import { useWorkspace } from "@/lib/workspace-context";
import { useManagedVenueEventOptions, useManagedVenueOptions } from "./use-managed-venue-option-resource";
import { matchesVenueBookingOptions } from "./venue-booking-option-filter";

// ─── Filter / Sort state ───────────────────────────────

export type SortField = "startsAt" | "createdAt" | "title" | "venueName";
export type SortDirection = "asc" | "desc";

export type VenueBookingFilters = {
    search: string;
    venueId: string | null;
    eventId: string | null;
    phases: Set<VenueBookingPhase>;
    scope: AttentionScope;
    dateRange: { start: string; end: string };
    sortField: SortField;
    sortDirection: SortDirection;
};

const defaultFilters: VenueBookingFilters = {
    search: "",
    venueId: null,
    eventId: null,
    phases: new Set<VenueBookingPhase>(["booked", "approved", "in_progress"]),
    scope: "all",
    dateRange: { start: "", end: "" },
    sortField: "startsAt",
    sortDirection: "asc",
};
const phases = venueBookingPhaseGroups.map(({ key }) => key);
const sortFields: SortField[] = ["startsAt", "createdAt", "title", "venueName"];
const filterKeys = ["venue", "event", "phase", attentionScopeKey, "start", "end", "sort"];

function toFilteredCalendarEvents(bookings: VenueBooking[], filters: VenueBookingFilters, at: Date): CalendarEvent<VenueBooking>[] {
    return bookings.flatMap((booking) => {
        const occurrences = booking.occurrences.length > 0 ? booking.occurrences : [booking];
        return occurrences.flatMap((occurrence, index) => {
            const phase = deriveVenueBookingPhase(booking.status, occurrence.startsAt, occurrence.endsAt, at);
            if (!filters.phases.has(phase) || !venueBookingWindowOverlapsDateRange(occurrence, filters.dateRange)) return [];
            return [{
                id: `${booking.id}:${index}`,
                date: new Date(occurrence.startsAt),
                label: booking.title,
                color: venueBookingPhaseColor[phase],
                data: booking,
            }];
        });
    });
}

// ─── Hook ──────────────────────────────────────────────

export function useVenueBookingFilters(bookings: VenueBooking[]) {
    const { state: { at } } = useVenueBookings();
    const { role, currentWorkspaceId } = useWorkspace();
    const canManageOptions = role?.can_manage_roles === true;
    const venues = useManagedVenueOptions();
    const events = useManagedVenueEventOptions();
    const { filterParams, search, setSearch, update } = useCollectionFilterQuery(filterKeys, currentWorkspaceId ?? "none");
    const filters = useMemo(() => ({
        search,
        venueId: filterParams.get("venue") || null,
        eventId: filterParams.get("event") || null,
        phases: readFilterSet(filterParams.get("phase"), phases, defaultFilters.phases),
        scope: readAttentionScope(filterParams.get(attentionScopeKey)),
        dateRange: readFilterDateRange(filterParams),
        ...readFilterSort(filterParams.get("sort"), sortFields, defaultFilters),
    }), [filterParams, search]);

    const results = useMemo(() => {
        let result = bookings;

        // Search
        if (filters.search) {
            const q = filters.search.toLowerCase();
            result = result.filter(
                (b) =>
                    b.title.toLowerCase().includes(q) ||
                    b.venueName.toLowerCase().includes(q) ||
                    b.requestedBy.toLowerCase().includes(q) ||
                    b.trackingCode.toLowerCase().includes(q),
            );
        }

        // A recurring series belongs in a range when any concrete occurrence
        // overlaps it. Legacy rows without embedded slots fall back to the
        // parent booking window.
        result = result.filter((booking) => venueBookingOverlapsDateRange(booking, filters.dateRange));

        result = result.filter((booking) => matchesVenueBookingOptions(booking, filters.venueId, filters.eventId));

        if (filters.scope === "attention") result = result.filter((booking) => getVenueApprovalAttention(booking, at) !== null);

        // Sort
        const dir = filters.sortDirection === "asc" ? 1 : -1;
        result = [...result].sort((a, b) => {
            switch (filters.sortField) {
                case "title":
                    return dir * a.title.localeCompare(b.title);
                case "venueName":
                    return dir * a.venueName.localeCompare(b.venueName);
                case "startsAt":
                    return dir * (new Date(a.startsAt).getTime() - new Date(b.startsAt).getTime());
                case "createdAt":
                    return dir * (new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime());
            }
        });

        return {
            calendarEvents: toFilteredCalendarEvents(result, filters, at),
            filtered: result.filter((booking) => filters.phases.has(deriveVenueBookingSeriesPhase(booking.status, booking.occurrences, at, booking))),
        };
    }, [at, bookings, filters]);

    // ─── Actions ───────────────────────────────────────

    function togglePhase(phase: VenueBookingPhase) {
        update(toggleFilterChange("phase", phases, phase, defaultFilters.phases));
    }

    function setScope(value: string) {
        update({ [attentionScopeKey]: writeAttentionScope(value) });
    }

    /** Clears the default phase filter so completed, rejected and cancelled bookings show too. */
    function showAll() {
        update({ phase: phases.join(",") });
    }

    function setDateStart(start: string) {
        update({ start: start || null });
    }

    function setDateEnd(end: string) {
        update({ end: end || null });
    }

    function setVenueId(venueId: string | null) {
        update({ venue: venueId });
    }

    function setEventId(eventId: string | null) {
        update({ event: eventId });
    }

    function setSort(field: SortField, direction: SortDirection) {
        update({ sort: writeFilterSort(field, direction, defaultFilters) });
    }

    function reset() {
        update({ q: null, venue: null, event: null, phase: null, [attentionScopeKey]: null, start: null, end: null, sort: null });
    }

    // Each filter group counts once; search and sort have their own controls.
    const activeFilterCount = [
        !areSetsEqual(filters.phases, defaultFilters.phases),
        filters.venueId !== null,
        filters.eventId !== null,
        filters.dateRange.start !== "" || filters.dateRange.end !== "",
    ].filter(Boolean).length;
    const hasResultFilters = Boolean(filters.search.trim()) || activeFilterCount > 0 || filters.scope !== defaultFilters.scope;
    // Only the default phase filter can be hiding bookings: nothing else is narrowing the list.
    const hidesByDefault = bookings.length > 0 && !hasResultFilters;
    const hasActiveFilters = hasResultFilters || filters.sortField !== defaultFilters.sortField || filters.sortDirection !== defaultFilters.sortDirection;

    return {
        filters,
        filtered: results.filtered,
        calendarEvents: results.calendarEvents,
        hasActiveFilters,
        activeFilterCount,
        hasResultFilters,
        hidesByDefault,
        setSearch,
        togglePhase,
        setScope,
        showAll,
        setDateStart,
        setDateEnd,
        setVenueId,
        setEventId,
        setSort,
        reset,
        options: {
            workspaceId: currentWorkspaceId,
            venues: { ...venues, canManage: canManageOptions },
            events: { ...events, canManage: canManageOptions },
        },
    };
}
