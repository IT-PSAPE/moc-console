import { Checkbox } from "@moc/ui/components/form/checkbox"
import { FormField } from "@moc/ui/components/form/form-field"
import { Input } from "@moc/ui/components/form/input"
import { FilterDrawer } from "@moc/ui/components/overlays/filter-drawer"
import { zoomRecurrenceLabel } from "@moc/types/streams/zoom-constants"
import type { ZoomRecurrenceType } from "@moc/types/streams/zoom"
import type { ChangeEvent } from "react"
import type { useZoomMeetingFilters } from "./use-zoom-meeting-filters"

type ZoomFilterGroupsProps = {
  filters: ReturnType<typeof useZoomMeetingFilters>
}

const recurrenceTypes: ZoomRecurrenceType[] = ["none", "daily", "weekly", "monthly"]

export function ZoomFilterGroups({ filters }: ZoomFilterGroupsProps) {
  const { filters: state, toggleRecurrenceType, setDateRange, setShowPast } = filters

  function handleRecurrenceChange(event: ChangeEvent<HTMLInputElement>) {
    toggleRecurrenceType(event.target.value as ZoomRecurrenceType)
  }

  function handleStartDateChange(event: ChangeEvent<HTMLInputElement>) {
    setDateRange(event.target.value, state.dateRange.end)
  }

  function handleEndDateChange(event: ChangeEvent<HTMLInputElement>) {
    setDateRange(state.dateRange.start, event.target.value)
  }

  function handleShowPastChange(event: ChangeEvent<HTMLInputElement>) {
    setShowPast(event.target.checked)
  }

  return (
    <>
      <FilterDrawer.Group label="Recurrence">
        <FilterDrawer.Options>
          {recurrenceTypes.map((type) => (
            <Checkbox key={type} checked={state.recurrenceTypes.has(type)} value={type} onChange={handleRecurrenceChange}>
              {zoomRecurrenceLabel[type]}
            </Checkbox>
          ))}
        </FilterDrawer.Options>
      </FilterDrawer.Group>
      <FilterDrawer.Group label="Start date">
        <FilterDrawer.Options>
          <FormField label="From" htmlFor="meeting-start-from">
            <Input id="meeting-start-from" aria-label="Meeting start date from" name="meeting-start-from" type="date" value={state.dateRange.start} onChange={handleStartDateChange} />
          </FormField>
          <FormField label="To" htmlFor="meeting-start-to">
            <Input id="meeting-start-to" aria-label="Meeting start date to" name="meeting-start-to" type="date" value={state.dateRange.end} onChange={handleEndDateChange} />
          </FormField>
        </FilterDrawer.Options>
      </FilterDrawer.Group>
      <FilterDrawer.Group label="Past meetings">
        <div>
          <Checkbox checked={state.showPast} onChange={handleShowPastChange}>
            Show past one-time meetings
          </Checkbox>
        </div>
      </FilterDrawer.Group>
    </>
  )
}
