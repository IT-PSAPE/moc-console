import { useMemo } from "react";
import type { AppliedFilter } from "@moc/ui/components/layout/applied-filters";
import { bookingStatusLabel } from "@moc/types/equipment";
import type { Booking, BookingStatus } from "@moc/types/equipment";
import { describeSelection } from "@/utils/describe-filter";
import { areSetsEqual } from "@/utils/sets";
import { useCurrentTime } from "@moc/ui/hooks/use-current-time";
import { attentionScopeKey, readAttentionScope, writeAttentionScope, type AttentionScope } from "@/features/schedule/attention-scope";
import { getBookingAttention } from "@/features/schedule/work-attention";
import { getBookingNextTime } from "./booking-next-time";
import { readFilterSet, readFilterSort, toggleFilterChange, useCollectionFilterQuery, writeFilterSort } from "@/hooks/use-collection-filter-query";

// ─── Filter / Sort state ───────────────────────────────

export type BookingSortField = "nextTime" | "checkedOutDate" | "expectedReturnAt" | "title" | "bookedBy";
export type SortDirection = "asc" | "desc";

export type BookingFilters = {
  search: string;
  statuses: Set<BookingStatus>;
  scope: AttentionScope;
  sortField: BookingSortField;
  sortDirection: SortDirection;
};

const defaultFilters: BookingFilters = {
  search: "",
  statuses: new Set<BookingStatus>(["booked", "checked_out"]),
  scope: "all",
  sortField: "nextTime",
  sortDirection: "asc",
};
const statuses = Object.keys(bookingStatusLabel) as BookingStatus[];
const sortFields: BookingSortField[] = ["nextTime", "checkedOutDate", "expectedReturnAt", "title", "bookedBy"];
const filterKeys = ["status", attentionScopeKey, "sort"];

// ─── Hook ──────────────────────────────────────────────

export function useBookingFilters(bookings: Booking[]) {
  const now = useCurrentTime();
  const { filterParams, search, setSearch, update } = useCollectionFilterQuery(filterKeys);
  const filters = useMemo(() => ({
    search,
    statuses: readFilterSet(filterParams.get("status"), statuses, defaultFilters.statuses),
    scope: readAttentionScope(filterParams.get(attentionScopeKey)),
    ...readFilterSort(filterParams.get("sort"), sortFields, defaultFilters),
  }), [filterParams, search]);

  const filtered = useMemo(() => {
    let result = bookings;

    // Search — title, tracking code, bookedBy, and any item's equipment name.
    if (filters.search) {
      const q = filters.search.toLowerCase();
      result = result.filter(
        (b) =>
          b.title.toLowerCase().includes(q) ||
          b.trackingCode.toLowerCase().includes(q) ||
          b.bookedBy.toLowerCase().includes(q) ||
          b.items.some((item) => item.equipmentName.toLowerCase().includes(q)),
      );
    }

    result = result.filter((booking) => filters.statuses.has(booking.status));
    if (filters.scope === "attention") result = result.filter((booking) => getBookingAttention(booking, now) !== null);

    // Sort
    const dir = filters.sortDirection === "asc" ? 1 : -1;
    result = [...result].sort((a, b) => {
      switch (filters.sortField) {
        case "nextTime":
          return dir * (getBookingNextTime(a) - getBookingNextTime(b));
        case "checkedOutDate":
          return dir * (new Date(a.checkedOutDate).getTime() - new Date(b.checkedOutDate).getTime());
        case "expectedReturnAt":
          return dir * (new Date(a.expectedReturnAt).getTime() - new Date(b.expectedReturnAt).getTime());
        case "title":
          return dir * a.title.localeCompare(b.title);
        case "bookedBy":
          return dir * a.bookedBy.localeCompare(b.bookedBy);
      }
    });

    return result;
  }, [bookings, filters, now]);

  // ─── Actions ─────────────────────────────────────────

  function toggleStatus(status: BookingStatus) {
    update(toggleFilterChange("status", statuses, status, defaultFilters.statuses));
  }

  function setScope(value: string) {
    update({ [attentionScopeKey]: writeAttentionScope(value) });
  }

  /** Clears the default status filter so returned and archived bookings show too. */
  function showAll() {
    update({ status: statuses.join(",") });
  }

  function setSort(field: BookingSortField, direction: SortDirection) {
    update({ sort: writeFilterSort(field, direction, defaultFilters) });
  }

  function reset() {
    update({ q: null, status: null, [attentionScopeKey]: null, sort: null });
  }

  function clearScope() { update({ [attentionScopeKey]: null }); }
  function clearStatuses() { update({ status: null }); }

  // Each filter group counts once; search and sort have their own controls.
  const applied: AppliedFilter[] = [];
  if (filters.scope !== defaultFilters.scope) applied.push({ label: "Attention", onRemove: clearScope });
  if (!areSetsEqual(filters.statuses, defaultFilters.statuses)) applied.push({ label: describeSelection(filters.statuses, bookingStatusLabel, "statuses"), onRemove: clearStatuses });
  const hasResultFilters = Boolean(filters.search.trim()) || applied.length > 0;
  // Only the default status filter can be hiding bookings: nothing else is narrowing the list.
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
    toggleStatus,
    setScope,
    showAll,
    setSort,
    reset,
  };
}
