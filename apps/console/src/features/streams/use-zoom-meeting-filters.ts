import { useCallback, useMemo, useState } from "react"
import type { AppliedFilter } from "@moc/ui/components/layout/applied-filters"
import { useCurrentTime } from "@moc/ui/hooks/use-current-time"
import type { ZoomMeeting, ZoomRecurrenceType } from "@moc/types/streams/zoom"
import { zoomRecurrenceLabel } from "@moc/types/streams/zoom-constants"
import { isWithinCalendarDateRange } from "@moc/utils/calendar-date-range"
import { describeDateRange, describeSelection } from "@/utils/describe-filter"

export type ZoomMeetingSortField = "topic" | "startTime" | "createdAt" | "duration"
export type SortDirection = "asc" | "desc"

export type ZoomMeetingFilters = {
  search: string
  recurrenceTypes: Set<ZoomRecurrenceType>
  dateRange: { start: string; end: string }
  showPast: boolean
  sortField: ZoomMeetingSortField
  sortDirection: SortDirection
}

const defaultFilters: ZoomMeetingFilters = {
  search: "",
  recurrenceTypes: new Set(),
  dateRange: { start: "", end: "" },
  showPast: false,
  sortField: "startTime",
  sortDirection: "asc",
}

function isMeetingPast(meeting: ZoomMeeting, now: Date): boolean {
  // Recurring meetings with no fixed end are never considered "past"
  if (meeting.recurrenceType !== "none") return false
  if (!meeting.startTime) return false
  return new Date(meeting.startTime) < now
}

export function useZoomMeetingFilters(meetings: ZoomMeeting[]) {
  const now = useCurrentTime()
  const [filters, setFilters] = useState<ZoomMeetingFilters>(defaultFilters)

  const results = useMemo(() => {
    let result = meetings

    if (filters.recurrenceTypes.size > 0) {
      result = result.filter((m) => filters.recurrenceTypes.has(m.recurrenceType))
    }

    if (filters.search) {
      const q = filters.search.toLowerCase()
      result = result.filter(
        (m) =>
          m.topic.toLowerCase().includes(q) ||
          m.description.toLowerCase().includes(q),
      )
    }

    result = result.filter((meeting) => isWithinCalendarDateRange(meeting.startTime, filters.dateRange))

    const dir = filters.sortDirection === "asc" ? 1 : -1
    result = [...result].sort((a, b) => {
      switch (filters.sortField) {
        case "topic":
          return dir * a.topic.localeCompare(b.topic)
        case "startTime": {
          const da = a.startTime ? new Date(a.startTime).getTime() : 0
          const db = b.startTime ? new Date(b.startTime).getTime() : 0
          return dir * (da - db)
        }
        case "createdAt":
          return dir * (new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime())
        case "duration":
          return dir * (a.duration - b.duration)
      }
    })

    return filters.showPast ? result : result.filter((meeting) => !isMeetingPast(meeting, now))
  }, [meetings, filters, now])

  const setSearch = useCallback((search: string) => {
    setFilters((f) => ({ ...f, search }))
  }, [])

  const toggleRecurrenceType = useCallback((type: ZoomRecurrenceType) => {
    setFilters((f) => {
      const next = new Set(f.recurrenceTypes)
      if (next.has(type)) next.delete(type)
      else next.add(type)
      return { ...f, recurrenceTypes: next }
    })
  }, [])

  const setDateRange = useCallback((start: string, end: string) => {
    setFilters((f) => ({ ...f, dateRange: { start, end } }))
  }, [])

  const setShowPast = useCallback((showPast: boolean) => {
    setFilters((f) => ({ ...f, showPast }))
  }, [])

  const setSort = useCallback((field: ZoomMeetingSortField, direction: SortDirection) => {
    setFilters((f) => ({ ...f, sortField: field, sortDirection: direction }))
  }, [])

  const reset = useCallback(() => {
    setFilters(defaultFilters)
  }, [])

  function clearRecurrenceTypes() { setFilters((f) => ({ ...f, recurrenceTypes: defaultFilters.recurrenceTypes })) }
  function clearDateRange() { setDateRange("", "") }
  function clearShowPast() { setShowPast(false) }

  const applied: AppliedFilter[] = []
  const dateRangeLabel = describeDateRange(filters.dateRange, "Meetings")
  if (filters.recurrenceTypes.size > 0) applied.push({ label: describeSelection(filters.recurrenceTypes, zoomRecurrenceLabel, "recurrences"), onRemove: clearRecurrenceTypes })
  if (dateRangeLabel) applied.push({ label: dateRangeLabel, onRemove: clearDateRange })
  if (filters.showPast) applied.push({ label: "Past meetings included", onRemove: clearShowPast })
  const hasChanges = applied.length > 0 || filters.sortField !== defaultFilters.sortField || filters.sortDirection !== defaultFilters.sortDirection

  return {
    filters,
    filtered: results,
    applied,
    hasChanges,
    setSearch,
    toggleRecurrenceType,
    setDateRange,
    setShowPast,
    setSort,
    reset,
  }
}
