import { Checkbox } from "@moc/ui/components/form/checkbox"
import { FormField } from "@moc/ui/components/form/form-field"
import { Input } from "@moc/ui/components/form/input"
import { FilterDrawer } from "@moc/ui/components/overlays/filter-drawer"
import { streamStatusLabel, streamPrivacyLabel } from "@moc/types/streams/stream-constants"
import type { StreamStatus, StreamPrivacy } from "@moc/types/streams/stream"
import type { ChangeEvent } from "react"
import type { useStreamFilters } from "./use-stream-filters"

type YouTubeFilterGroupsProps = {
  filters: ReturnType<typeof useStreamFilters>
}

const statuses: StreamStatus[] = ["created", "ready", "live"]
const privacies: StreamPrivacy[] = ["public", "private", "unlisted"]

export function YouTubeFilterGroups({ filters }: YouTubeFilterGroupsProps) {
  const { filters: state, toggleStatus, togglePrivacy, setScheduledDateRange, setShowCompleted } = filters

  function handleStatusChange(event: ChangeEvent<HTMLInputElement>) {
    toggleStatus(event.target.value as StreamStatus)
  }

  function handlePrivacyChange(event: ChangeEvent<HTMLInputElement>) {
    togglePrivacy(event.target.value as StreamPrivacy)
  }

  function handleStartDateChange(event: ChangeEvent<HTMLInputElement>) {
    setScheduledDateRange(event.target.value, state.scheduledDateRange.end)
  }

  function handleEndDateChange(event: ChangeEvent<HTMLInputElement>) {
    setScheduledDateRange(state.scheduledDateRange.start, event.target.value)
  }

  function handleShowCompletedChange(event: ChangeEvent<HTMLInputElement>) {
    setShowCompleted(event.target.checked)
  }

  return (
    <>
      <FilterDrawer.Group label="Status">
        <FilterDrawer.Options>
          {statuses.map((status) => (
            <Checkbox key={status} checked={state.statuses.has(status)} value={status} onChange={handleStatusChange}>
              {streamStatusLabel[status]}
            </Checkbox>
          ))}
        </FilterDrawer.Options>
      </FilterDrawer.Group>
      <FilterDrawer.Group label="Visibility">
        <FilterDrawer.Options>
          {privacies.map((privacy) => (
            <Checkbox key={privacy} checked={state.privacies.has(privacy)} value={privacy} onChange={handlePrivacyChange}>
              {streamPrivacyLabel[privacy]}
            </Checkbox>
          ))}
        </FilterDrawer.Options>
      </FilterDrawer.Group>
      <FilterDrawer.Group label="Scheduled date">
        <FilterDrawer.Options>
          <FormField label="From" htmlFor="stream-scheduled-from">
            <Input id="stream-scheduled-from" aria-label="Scheduled from date" name="stream-scheduled-from" type="date" value={state.scheduledDateRange.start} onChange={handleStartDateChange} />
          </FormField>
          <FormField label="To" htmlFor="stream-scheduled-to">
            <Input id="stream-scheduled-to" aria-label="Scheduled to date" name="stream-scheduled-to" type="date" value={state.scheduledDateRange.end} onChange={handleEndDateChange} />
          </FormField>
        </FilterDrawer.Options>
      </FilterDrawer.Group>
      <FilterDrawer.Group label="Completed streams">
        <div>
          <Checkbox checked={state.showCompleted} onChange={handleShowCompletedChange}>
            Show completed streams
          </Checkbox>
        </div>
      </FilterDrawer.Group>
    </>
  )
}
