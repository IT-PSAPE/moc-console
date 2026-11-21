import { useMemo } from "react";
import { equipmentCategoryLabel, equipmentStatusLabel } from "@moc/types/equipment";
import type { Equipment } from "@moc/types/equipment/equipment";
import type { EquipmentCategory } from "@moc/types/equipment/category";
import type { EquipmentStatus } from "@moc/types/equipment/status";
import { areSetsEqual } from "@/utils/sets";
import { readFilterSet, readFilterSort, toggleFilterValue, useCollectionFilterQuery, writeFilterSort } from "@/hooks/use-collection-filter-query";

// ─── Filter / Sort state ───────────────────────────────

export type SortField = "name" | "lastActiveDate" | "category";
export type SortDirection = "asc" | "desc";

export type EquipmentFilters = {
  search: string;
  categories: Set<EquipmentCategory>;
  statuses: Set<EquipmentStatus>;
  sortField: SortField;
  sortDirection: SortDirection;
};

const defaultFilters: EquipmentFilters = {
  search: "",
  categories: new Set(),
  statuses: new Set<EquipmentStatus>(["available", "booked", "booked_out", "maintenance"]),
  sortField: "name",
  sortDirection: "asc",
};
const categories = Object.keys(equipmentCategoryLabel) as EquipmentCategory[];
const statuses = Object.keys(equipmentStatusLabel) as EquipmentStatus[];
const sortFields: SortField[] = ["name", "lastActiveDate", "category"];
const filterKeys = ["category", "status", "sort"];

// ─── Hook ──────────────────────────────────────────────

export function useEquipmentFilters(equipment: Equipment[]) {
  const { filterParams, search, setSearch, update } = useCollectionFilterQuery(filterKeys);
  const filters = useMemo(() => ({
    search,
    categories: readFilterSet(filterParams.get("category"), categories, defaultFilters.categories),
    statuses: readFilterSet(filterParams.get("status"), statuses, defaultFilters.statuses),
    ...readFilterSort(filterParams.get("sort"), sortFields, defaultFilters),
  }), [filterParams, search]);

  const filtered = useMemo(() => {
    let result = equipment;

    // Search
    if (filters.search) {
      const q = filters.search.toLowerCase();
      result = result.filter(
        (e) =>
          e.name.toLowerCase().includes(q) ||
          e.serialNumber.toLowerCase().includes(q) ||
          (e.bookedBy && e.bookedBy.toLowerCase().includes(q)),
      );
    }

    // Category filter
    if (filters.categories.size > 0) {
      result = result.filter((e) => filters.categories.has(e.category));
    }

    // Status filter
    result = result.filter((e) => filters.statuses.has(e.status));

    // Sort
    const dir = filters.sortDirection === "asc" ? 1 : -1;
    result = [...result].sort((a, b) => {
      switch (filters.sortField) {
        case "name":
          return dir * a.name.localeCompare(b.name);
        case "lastActiveDate":
          return dir * (new Date(a.lastActiveDate).getTime() - new Date(b.lastActiveDate).getTime());
        case "category":
          return dir * a.category.localeCompare(b.category);
      }
    });

    return result;
  }, [equipment, filters]);

  // ─── Actions ─────────────────────────────────────────

  function toggleCategory(category: EquipmentCategory) {
    update({ category: toggleFilterValue(filters.categories, category, defaultFilters.categories) });
  }

  function toggleStatus(status: EquipmentStatus) {
    update({ status: toggleFilterValue(filters.statuses, status, defaultFilters.statuses) });
  }

  function setSort(field: SortField, direction: SortDirection) {
    update({ sort: writeFilterSort(field, direction, defaultFilters) });
  }

  function reset() {
    update({ q: null, category: null, status: null, sort: null });
  }

  // Each filter group counts once; search and sort have their own controls.
  const activeFilterCount = [filters.categories.size > 0, !areSetsEqual(filters.statuses, defaultFilters.statuses)].filter(Boolean).length;
  const hasResultFilters = Boolean(filters.search.trim()) || activeFilterCount > 0;
  const hasActiveFilters = hasResultFilters || filters.sortField !== defaultFilters.sortField || filters.sortDirection !== defaultFilters.sortDirection;

  return {
    filters,
    filtered,
    hasActiveFilters,
    activeFilterCount,
    hasResultFilters,
    setSearch,
    toggleCategory,
    toggleStatus,
    setSort,
    reset,
  };
}
