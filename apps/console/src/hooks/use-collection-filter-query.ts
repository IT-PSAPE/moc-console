import { useEffect, useRef } from "react";
import { useSearchParams } from "react-router-dom";
import { areSetsEqual } from "@/utils/sets";
import { parseSortValue } from "@/utils/parse-sort-value";

type FilterChanges = Record<string, string | null>;
/** Changes, or a function that derives them from the latest filter params so rapid updates compose. */
type FilterUpdate = FilterChanges | ((latestFilterParams: URLSearchParams) => FilterChanges);

const emptyParams = new URLSearchParams();
const scopeKey = "filterScope";

export function getScopedFilterParams(params: URLSearchParams, scope: string): URLSearchParams {
  return params.get(scopeKey) === scope ? params : emptyParams;
}

export function useCollectionFilterQuery(filterKeys: readonly string[], scope?: string) {
  const [searchParams, setSearchParams] = useSearchParams();
  const filterParams = scope === undefined ? searchParams : getScopedFilterParams(searchParams, scope);
  const search = searchParams.get("q") ?? "";
  // Navigation renders after the event handler returns, so a second update before then must build on the first.
  const pending = useRef<{ rendered: string; params: URLSearchParams } | null>(null);

  useEffect(() => { pending.current = null; }, [searchParams]);

  function update(request: FilterUpdate): void {
    const latest = pending.current?.rendered === searchParams.toString() ? pending.current.params : searchParams;
    const latestFilterParams = scope === undefined ? latest : getScopedFilterParams(latest, scope);
    const changes = typeof request === "function" ? request(latestFilterParams) : request;
    const next = new URLSearchParams(latest);
    const updatesScopedFilters = scope !== undefined && filterKeys.some((key) => key in changes);
    if (updatesScopedFilters && latestFilterParams !== latest) {
      for (const key of filterKeys) next.delete(key);
    }
    for (const [key, value] of Object.entries(changes)) {
      if (value === null) next.delete(key);
      else next.set(key, value);
    }
    if (updatesScopedFilters) {
      if (filterKeys.some((key) => next.has(key))) next.set(scopeKey, scope);
      else next.delete(scopeKey);
    }
    if (next.toString() === latest.toString()) return;
    pending.current = { rendered: searchParams.toString(), params: next };
    setSearchParams(next, { replace: true });
  }

  function setSearch(value: string): void {
    update({ q: value.trim() ? value : null });
  }

  return { filterParams, search, setSearch, update };
}

export function readFilterSet<T extends string>(raw: string | null, allowed: readonly T[], defaults: Set<T>): Set<T> {
  if (raw === null) return defaults;
  const requested = raw.split(",");
  const selected = new Set(allowed.filter((value) => requested.includes(value)));
  return raw === "" || selected.size > 0 ? selected : defaults;
}

function toggleFilterValue<T extends string>(current: Set<T>, value: T, defaults: Set<T>): string | null {
  const next = new Set(current);
  if (next.has(value)) next.delete(value);
  else next.add(value);
  return areSetsEqual(next, defaults) ? null : [...next].join(",");
}

/** A `update` argument that toggles one value of a multi-select filter, based on the latest URL. */
export function toggleFilterChange<T extends string>(key: string, allowed: readonly T[], value: T, defaults: Set<T>): (latestFilterParams: URLSearchParams) => FilterChanges {
  return (latestFilterParams) => ({ [key]: toggleFilterValue(readFilterSet(latestFilterParams.get(key), allowed, defaults), value, defaults) });
}

type SortDirection = "asc" | "desc";
type FilterSort<T> = { sortField: T; sortDirection: SortDirection };

export function readFilterSort<T extends string>(raw: string | null, fields: readonly T[], defaults: FilterSort<T>): FilterSort<T> {
  if (!raw) return { sortField: defaults.sortField, sortDirection: defaults.sortDirection };
  const [field, direction] = parseSortValue(raw);
  const sortField = fields.find((candidate) => candidate === field);
  if (sortField && (direction === "asc" || direction === "desc")) return { sortField, sortDirection: direction };
  return { sortField: defaults.sortField, sortDirection: defaults.sortDirection };
}

export function writeFilterSort<T>(sortField: T, sortDirection: SortDirection, defaults: FilterSort<T>): string | null {
  return sortField === defaults.sortField && sortDirection === defaults.sortDirection ? null : `${sortField}-${sortDirection}`;
}

export function readFilterDateRange(params: URLSearchParams): { start: string; end: string } {
  function readDate(key: string): string {
    const value = params.get(key) ?? "";
    return /^\d{4,}-\d{2}-\d{2}$/.test(value) && Number.isFinite(Date.parse(value)) ? value : "";
  }
  return { start: readDate("start"), end: readDate("end") };
}
