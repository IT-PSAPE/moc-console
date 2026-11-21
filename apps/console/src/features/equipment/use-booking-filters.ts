import { useMemo } from "react";
import { bookingStatusLabel } from "@moc/types/equipment";
import type { Booking, BookingStatus } from "@moc/types/equipment";
import { areSetsEqual } from "@/utils/sets";
import { readFilterSet, readFilterSort, toggleFilterValue, useCollectionFilterQuery, writeFilterSort } from "@/hooks/use-collection-filter-query";

// ─── Filter / Sort state ───────────────────────────────

export type BookingSortField = "checkedOutDate" | "expectedReturnAt" | "title" | "bookedBy";
export type SortDirection = "asc" | "desc";

export type BookingFilters = {
  search: string;
  statuses: Set<BookingStatus>;
  sortField: BookingSortField;
  sortDirection: SortDirection;
};

const defaultFilters: BookingFilters = {
  search: "",
  statuses: new Set<BookingStatus>(["booked", "checked_out"]),
  sortField: "checkedOutDate",
  sortDirection: "desc",
};
const statuses = Object.keys(bookingStatusLabel) as BookingStatus[];
const sortFields: BookingSortField[] = ["checkedOutDate", "expectedReturnAt", "title", "bookedBy"];
const filterKeys = ["status", "sort"];

// ─── Hook ──────────────────────────────────────────────

export function useBookingFilters(bookings: Booking[]) {
  const { filterParams, search, setSearch, update } = useCollectionFilterQuery(filterKeys);
  const filters = useMemo(() => ({
    search,
    statuses: readFilterSet(filterParams.get("status"), statuses, defaultFilters.statuses),
    ...readFilterSort(filterParams.get("sort"), sortFields, defaultFilters),
  }), [filterParams, search]);

  const filtered = useMemo(() => {
    let result = bookings;

    // Search — title, bookedBy, and any item's equipment name.
    if (filters.search) {
      const q = filters.search.toLowerCase();
      result = result.filter(
        (b) =>
          b.title.toLowerCase().includes(q) ||
          b.bookedBy.toLowerCase().includes(q) ||
          b.items.some((item) => item.equipmentName.toLowerCase().includes(q)),
      );
    }

    result = result.filter((booking) => filters.statuses.has(booking.status));

    // Sort
    const dir = filters.sortDirection === "asc" ? 1 : -1;
    result = [...result].sort((a, b) => {
      switch (filters.sortField) {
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
  }, [bookings, filters]);

  // ─── Actions ─────────────────────────────────────────

  function toggleStatus(status: BookingStatus) {
    update({ status: toggleFilterValue(filters.statuses, status, defaultFilters.statuses) });
  }

  function setSort(field: BookingSortField, direction: SortDirection) {
    update({ sort: writeFilterSort(field, direction, defaultFilters) });
  }

  function reset() {
    update({ q: null, status: null, sort: null });
  }

  const hasResultFilters = Boolean(filters.search.trim()) || !areSetsEqual(filters.statuses, defaultFilters.statuses);
  const hasActiveFilters = hasResultFilters || filters.sortField !== defaultFilters.sortField || filters.sortDirection !== defaultFilters.sortDirection;

  return {
    filters,
    filtered,
    hasActiveFilters,
    hasResultFilters,
    setSearch,
    toggleStatus,
    setSort,
    reset,
  };
}
