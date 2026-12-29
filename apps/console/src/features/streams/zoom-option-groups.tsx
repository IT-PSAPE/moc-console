import type { ChangeEvent } from "react"
import { Checkbox } from "@moc/ui/components/form/checkbox"
import { CollectionOptions } from "@moc/ui/components/overlays/collection-options"
import { zoomRecurrenceLabel } from "@moc/types/streams/zoom-constants"
import type { ZoomRecurrenceType } from "@moc/types/streams/zoom"
import { CollectionDateRangeGroup } from "@/features/collection-date-range-group"
import { CollectionSortGroup, type SortItem } from "@/features/collection-sort-group"
import type { useZoomMeetingFilters, ZoomMeetingSortField } from "./use-zoom-meeting-filters"

type ZoomOptionGroupsProps = {
  filters: ReturnType<typeof useZoomMeetingFilters>
}

const recurrenceTypes: ZoomRecurrenceType[] = ["none", "daily", "weekly", "monthly"]
const sortItems: SortItem<ZoomMeetingSortField>[] = [
  { value: "startTime-desc", label: "Start time, latest first" },
  { value: "startTime-asc", label: "Start time, earliest first" },
  { value: "createdAt-desc", label: "Created, newest first" },
  { value: "createdAt-asc", label: "Created, oldest first" },
  { value: "topic-asc", label: "Topic, A to Z" },
  { value: "topic-desc", label: "Topic, Z to A" },
  { value: "duration-asc", label: "Duration, shortest first" },
  { value: "duration-desc", label: "Duration, longest first" },
]

export function ZoomOptionGroups({ filters }: ZoomOptionGroupsProps) {
  const { filters: state, toggleRecurrenceType, setDateRange, setShowPast, setSort } = filters

  function handleRecurrenceChange(event: ChangeEvent<HTMLInputElement>) {
    toggleRecurrenceType(event.target.value as ZoomRecurrenceType)
  }

  function handleStartDateChange(start: string) {
    setDateRange(start, state.dateRange.end)
  }

  function handleEndDateChange(end: string) {
    setDateRange(state.dateRange.start, end)
  }

  function handleShowPastChange(event: ChangeEvent<HTMLInputElement>) {
    setShowPast(event.target.checked)
  }

  function renderRecurrence(type: ZoomRecurrenceType) {
    return <Checkbox key={type} checked={state.recurrenceTypes.has(type)} value={type} onChange={handleRecurrenceChange}>{zoomRecurrenceLabel[type]}</Checkbox>
  }

  return (
    <>
      <CollectionOptions.Group label="Recurrence">
        <CollectionOptions.Grid>{recurrenceTypes.map(renderRecurrence)}</CollectionOptions.Grid>
      </CollectionOptions.Group>
      <CollectionDateRangeGroup label="Start date" name="meeting-start" value={state.dateRange} onStartChange={handleStartDateChange} onEndChange={handleEndDateChange} />
      <CollectionOptions.Group label="Past meetings">
        <CollectionOptions.Grid><Checkbox className="col-span-2" checked={state.showPast} onChange={handleShowPastChange}>Include past one-time meetings</Checkbox></CollectionOptions.Grid>
      </CollectionOptions.Group>
      <CollectionSortGroup name="meeting-sort" items={sortItems} field={state.sortField} direction={state.sortDirection} onSortChange={setSort} />
    </>
  )
}
