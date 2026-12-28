import { useCallback, useMemo, useState } from "react"
import type { AppliedFilter } from "@moc/ui/components/layout/applied-filters"
import type { Stream, StreamStatus, StreamPrivacy } from "@moc/types/streams/stream"
import { streamPrivacyLabel, streamStatusLabel } from "@moc/types/streams/stream-constants"
import { isWithinCalendarDateRange } from "@moc/utils/calendar-date-range"
import { describeDateRange, describeSelection } from "@/utils/describe-filter"

export type StreamSortField = "title" | "scheduledStartTime" | "createdAt" | "status"
export type SortDirection = "asc" | "desc"

export type StreamFilters = {
  search: string
  statuses: Set<StreamStatus>
  privacies: Set<StreamPrivacy>
  scheduledDateRange: { start: string; end: string }
  showCompleted: boolean
  sortField: StreamSortField
  sortDirection: SortDirection
}

const defaultFilters: StreamFilters = {
  search: "",
  statuses: new Set(),
  privacies: new Set(),
  scheduledDateRange: { start: "", end: "" },
  showCompleted: false,
  sortField: "scheduledStartTime",
  sortDirection: "desc",
}

export function useStreamFilters(streams: Stream[]) {
  const [filters, setFilters] = useState<StreamFilters>(defaultFilters)

  const results = useMemo(() => {
    let result = streams

    if (filters.privacies.size > 0) {
      result = result.filter((s) => filters.privacies.has(s.privacyStatus))
    }

    if (filters.search) {
      const q = filters.search.toLowerCase()
      result = result.filter(
        (s) =>
          s.title.toLowerCase().includes(q) ||
          s.description.toLowerCase().includes(q),
      )
    }

    result = result.filter((stream) => isWithinCalendarDateRange(stream.scheduledStartTime, filters.scheduledDateRange))

    const dir = filters.sortDirection === "asc" ? 1 : -1
    result = [...result].sort((a, b) => {
      switch (filters.sortField) {
        case "title":
          return dir * a.title.localeCompare(b.title)
        case "scheduledStartTime": {
          const da = a.scheduledStartTime ? new Date(a.scheduledStartTime).getTime() : 0
          const db = b.scheduledStartTime ? new Date(b.scheduledStartTime).getTime() : 0
          return dir * (da - db)
        }
        case "createdAt":
          return dir * (new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime())
        case "status":
          return dir * a.streamStatus.localeCompare(b.streamStatus)
      }
    })

    const filtered = result.filter((stream) => {
      if (!filters.showCompleted && stream.streamStatus === "complete") return false
      return filters.statuses.size === 0 || filters.statuses.has(stream.streamStatus)
    })

    return filtered
  }, [streams, filters])

  const setSearch = useCallback((search: string) => {
    setFilters((f) => ({ ...f, search }))
  }, [])

  const toggleStatus = useCallback((status: StreamStatus) => {
    setFilters((f) => {
      const next = new Set(f.statuses)
      if (next.has(status)) next.delete(status)
      else next.add(status)
      return { ...f, statuses: next }
    })
  }, [])

  const togglePrivacy = useCallback((privacy: StreamPrivacy) => {
    setFilters((f) => {
      const next = new Set(f.privacies)
      if (next.has(privacy)) next.delete(privacy)
      else next.add(privacy)
      return { ...f, privacies: next }
    })
  }, [])

  const setScheduledDateRange = useCallback((start: string, end: string) => {
    setFilters((f) => ({ ...f, scheduledDateRange: { start, end } }))
  }, [])

  const setShowCompleted = useCallback((showCompleted: boolean) => {
    setFilters((f) => ({ ...f, showCompleted }))
  }, [])

  const setSort = useCallback((field: StreamSortField, direction: SortDirection) => {
    setFilters((f) => ({ ...f, sortField: field, sortDirection: direction }))
  }, [])

  const reset = useCallback(() => {
    setFilters(defaultFilters)
  }, [])

  function clearStatuses() { setFilters((f) => ({ ...f, statuses: defaultFilters.statuses })) }
  function clearPrivacies() { setFilters((f) => ({ ...f, privacies: defaultFilters.privacies })) }
  function clearDateRange() { setScheduledDateRange("", "") }
  function clearShowCompleted() { setShowCompleted(false) }

  const applied: AppliedFilter[] = []
  const dateRangeLabel = describeDateRange(filters.scheduledDateRange, "Scheduled")
  if (filters.statuses.size > 0) applied.push({ label: describeSelection(filters.statuses, streamStatusLabel, "statuses"), onRemove: clearStatuses })
  if (filters.showCompleted) applied.push({ label: "Completed included", onRemove: clearShowCompleted })
  if (filters.privacies.size > 0) applied.push({ label: describeSelection(filters.privacies, streamPrivacyLabel, "visibilities"), onRemove: clearPrivacies })
  if (dateRangeLabel) applied.push({ label: dateRangeLabel, onRemove: clearDateRange })
  const hasChanges = applied.length > 0 || filters.sortField !== defaultFilters.sortField || filters.sortDirection !== defaultFilters.sortDirection

  return {
    filters,
    filtered: results,
    applied,
    hasChanges,
    setSearch,
    toggleStatus,
    togglePrivacy,
    setScheduledDateRange,
    setShowCompleted,
    setSort,
    reset,
  }
}
