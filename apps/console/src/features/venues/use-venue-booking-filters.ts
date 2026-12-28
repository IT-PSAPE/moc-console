import { useMemo } from "react";
import type { AppliedFilter } from "@moc/ui/components/layout/applied-filters";
import type { VenueBooking, VenueBookingPhase } from "@moc/types/venues";
import { deriveVenueBookingSeriesPhase, venueBookingPhaseGroups } from "@moc/types/venues";
import { describeDateRange, describeSelection } from "@/utils/describe-filter";
import { areSetsEqual } from "@/utils/sets";
import { attentionScopeKey, readAttentionScope, writeAttentionScope, type AttentionScope } from "@/features/schedule/attention-scope";
import { getVenueApprovalAttention } from "@/features/schedule/work-attention";
import { readFilterDateRange, readFilterSet, readFilterSort, toggleFilterChange, useCollectionFilterQuery, writeFilterSort } from "@/hooks/use-collection-filter-query";
import { useVenueBookings } from "./venue-bookings-provider";
import { venueBookingOverlapsDateRange } from "./venue-booking-date-range";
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
const phaseLabels: Partial<Record<VenueBookingPhase, string>> = Object.fromEntries(venueBookingPhaseGroups.map(({ key, label }) => [key, label]));
const sortFields: SortField[] = ["startsAt", "createdAt", "title", "venueName"];
const filterKeys = ["venue", "event", "phase", attentionScopeKey, "start", "end", "sort"];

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

    const filtered = useMemo(() => {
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

        return result.filter((booking) => filters.phases.has(deriveVenueBookingSeriesPhase(booking.status, booking.occurrences, at, booking)));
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

    function clearScope() { update({ [attentionScopeKey]: null }); }
    function clearPhases() { update({ phase: null }); }
    function clearVenue() { setVenueId(null); }
    function clearEvent() { setEventId(null); }
    function clearDateRange() { update({ start: null, end: null }); }

    // Each filter group counts once; search and sort have their own controls.
    const applied: AppliedFilter[] = [];
    const dateRangeLabel = describeDateRange(filters.dateRange, "Booked");
    if (filters.scope !== defaultFilters.scope) applied.push({ label: "Attention", onRemove: clearScope });
    if (!areSetsEqual(filters.phases, defaultFilters.phases)) applied.push({ label: describeSelection(filters.phases, phaseLabels, "statuses"), onRemove: clearPhases });
    if (filters.venueId !== null) applied.push({ label: venues.options.find(({ id }) => id === filters.venueId)?.name ?? "Venue", onRemove: clearVenue });
    if (filters.eventId !== null) applied.push({ label: events.options.find(({ id }) => id === filters.eventId)?.name ?? "Event type", onRemove: clearEvent });
    if (dateRangeLabel) applied.push({ label: dateRangeLabel, onRemove: clearDateRange });
    const hasResultFilters = Boolean(filters.search.trim()) || applied.length > 0;
    // Only the default phase filter can be hiding bookings: nothing else is narrowing the list.
    const hidesByDefault = bookings.length > 0 && !hasResultFilters;
    const hasActiveFilters = hasResultFilters || filters.sortField !== defaultFilters.sortField || filters.sortDirection !== defaultFilters.sortDirection;

    return {
        filters,
        filtered,
        hasActiveFilters,
        applied,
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
