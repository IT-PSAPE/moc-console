import { useMemo, useState } from "react";
import type { AppliedFilter } from "@moc/ui/components/layout/applied-filters";
import { statusLabel, type Request, type RequestCategoryDefinition } from "@moc/types/requests";
import type { Status } from "@moc/types/requests/status";
import { isWithinCalendarDateRange } from "@moc/utils/calendar-date-range";
import { describeDateRange, describeSelection } from "@/utils/describe-filter";
import { areSetsEqual } from "@/utils/sets";
import { compareDueDates } from "./request-due-sort";
import { readFilterDateRange, readFilterSet, readFilterSort, toggleFilterChange, useCollectionFilterQuery, writeFilterSort } from "@/hooks/use-collection-filter-query";
import { useWorkspace } from "@/lib/workspace-context";
import { useWorkspaceCacheLifecycle } from "@/hooks/use-workspace-cache-lifecycle";

// ─── Filter / Sort state ───────────────────────────────

export type SortField = "title" | "dueDate" | "createdAt" | "category";
export type SortDirection = "asc" | "desc";

export type RequestFilters = {
    search: string;
    category: string | null;
    statuses: Set<Status>;
    dateRange: { start: string; end: string };
    sortField: SortField;
    sortDirection: SortDirection;
};

const defaultFilters: RequestFilters = {
    search: "",
    category: null,
    statuses: new Set<Status>(["not_started", "in_progress"]),
    dateRange: { start: "", end: "" },
    sortField: "dueDate",
    sortDirection: "asc",
};

const statuses = Object.keys(statusLabel) as Status[];
const sortFields: SortField[] = ["title", "dueDate", "createdAt", "category"];
const filterKeys = ["category", "status", "start", "end", "sort"];

export function filterRequestsByType(requests: Request[], type: string | null): Request[] {
    return type ? requests.filter((request) => request.category === type) : requests;
}

export function hasRequestResettableState(filters: RequestFilters, hasActiveFilters: boolean, workView: string): boolean {
    return hasActiveFilters || filters.search !== "" || filters.sortField !== defaultFilters.sortField || filters.sortDirection !== defaultFilters.sortDirection || workView !== "all";
}

// ─── Hook ──────────────────────────────────────────────

export function useRequestFilters(requests: Request[], categories: RequestCategoryDefinition[] = []) {
    const { currentWorkspaceId } = useWorkspace();
    const { generation } = useWorkspaceCacheLifecycle();
    const { filterParams, search, setSearch: setUrlSearch, update } = useCollectionFilterQuery(filterKeys, currentWorkspaceId ?? "none");
    const [privateSearch, setPrivateSearch] = useState<{ generation: number; value: string } | null>(null);
    const query = privateSearch?.generation === generation ? privateSearch.value : search;
    const filters = useMemo(() => ({
        search: query,
        category: filterParams.get("category") || null,
        statuses: readFilterSet(filterParams.get("status"), statuses, defaultFilters.statuses),
        dateRange: readFilterDateRange(filterParams),
        ...readFilterSort(filterParams.get("sort"), sortFields, defaultFilters),
    }), [filterParams, query]);

    const filtered = useMemo(() => {
        let result = filterRequestsByType(requests, filters.category);

        // Search
        if (filters.search) {
            const q = filters.search.toLowerCase();
            result = result.filter(
                (r) =>
                    r.title.toLowerCase().includes(q) ||
                    r.what.toLowerCase().includes(q) ||
                    r.who.toLowerCase().includes(q),
            );
        }

        // Date range
        result = result.filter((request) => isWithinCalendarDateRange(request.dueDate, filters.dateRange));
        result = result.filter((request) => filters.statuses.has(request.status));

        // Sort
        const dir = filters.sortDirection === "asc" ? 1 : -1;
        result = [...result].sort((a, b) => {
            switch (filters.sortField) {
                case "title":
                    return dir * a.title.localeCompare(b.title);
                case "dueDate":
                    return compareDueDates(a.dueDate, b.dueDate, dir);
                case "createdAt":
                    return dir * (new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime());
                case "category":
                    return dir * a.category.localeCompare(b.category);
            }
        });

        return result;
    }, [requests, filters]);

    // ─── Actions ───────────────────────────────────────

    function setSearch(value: string): void {
        // A tracking code grants access on the public portal. Keep the typed value out of the URL.
        const mayContainCode = value.toUpperCase().includes("REQ-");
        setPrivateSearch(mayContainCode ? { generation, value } : null);
        setUrlSearch(mayContainCode ? "" : value);
    }

    function setCategory(category: string | null) {
        update({ category });
    }

    function toggleStatus(status: Status) {
        update(toggleFilterChange("status", statuses, status, defaultFilters.statuses));
    }

    /** Clears the default status filter so completed and archived requests show too. */
    function showAll() {
        update({ status: statuses.join(",") });
    }

    function setDateStart(start: string) {
        update({ start: start || null });
    }

    function setDateEnd(end: string) {
        update({ end: end || null });
    }

    function setSort(field: SortField, direction: SortDirection) {
        update({ sort: writeFilterSort(field, direction, defaultFilters) });
    }

    function reset() {
        clearPrivateSearch();
        update({ q: null, workView: null, category: null, status: null, start: null, end: null, sort: null });
    }

    function clearPrivateSearch(): void {
        setPrivateSearch(null);
    }

    function clearStatuses() { update({ status: null }); }
    function clearCategory() { setCategory(null); }
    function clearDateRange() { update({ start: null, end: null }); }

    // Each filter group counts once; search and sort have their own controls.
    const applied: AppliedFilter[] = [];
    const dateRangeLabel = describeDateRange(filters.dateRange, "Due");
    if (!areSetsEqual(filters.statuses, defaultFilters.statuses)) applied.push({ label: describeSelection(filters.statuses, statusLabel, "statuses"), onRemove: clearStatuses });
    if (filters.category !== null) applied.push({ label: categories.find(({ key }) => key === filters.category)?.name ?? "Type", onRemove: clearCategory });
    if (dateRangeLabel) applied.push({ label: dateRangeLabel, onRemove: clearDateRange });
    const hasActiveFilters = applied.length > 0;

    // True when the current view includes archived requests, so callers know
    // they must have loaded them.
    const includesArchived = filters.statuses.has("archived");

    return {
        filters,
        filtered,
        hasActiveFilters,
        applied,
        includesArchived,
        setSearch,
        clearPrivateSearch,
        setCategory,
        toggleStatus,
        showAll,
        setDateStart,
        setDateEnd,
        setSort,
        reset,
    };
}
