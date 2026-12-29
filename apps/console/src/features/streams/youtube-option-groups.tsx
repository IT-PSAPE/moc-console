import type { ChangeEvent } from "react"
import { Checkbox } from "@moc/ui/components/form/checkbox"
import { CollectionOptions } from "@moc/ui/components/overlays/collection-options"
import { streamStatusLabel, streamPrivacyLabel } from "@moc/types/streams/stream-constants"
import type { StreamStatus, StreamPrivacy } from "@moc/types/streams/stream"
import { CollectionDateRangeGroup } from "@/features/collection-date-range-group"
import { CollectionSortGroup, type SortItem } from "@/features/collection-sort-group"
import type { StreamSortField, useStreamFilters } from "./use-stream-filters"

type YouTubeOptionGroupsProps = {
  filters: ReturnType<typeof useStreamFilters>
}

const statuses: StreamStatus[] = ["created", "ready", "live"]
const privacies: StreamPrivacy[] = ["public", "private", "unlisted"]
const sortItems: SortItem<StreamSortField>[] = [
  { value: "scheduledStartTime-desc", label: "Scheduled, latest first" },
  { value: "scheduledStartTime-asc", label: "Scheduled, earliest first" },
  { value: "createdAt-desc", label: "Created, newest first" },
  { value: "createdAt-asc", label: "Created, oldest first" },
  { value: "title-asc", label: "Title, A to Z" },
  { value: "title-desc", label: "Title, Z to A" },
  { value: "status-asc", label: "Status, A to Z" },
  { value: "status-desc", label: "Status, Z to A" },
]

export function YouTubeOptionGroups({ filters }: YouTubeOptionGroupsProps) {
  const { filters: state, toggleStatus, togglePrivacy, setScheduledDateRange, setShowCompleted, setSort } = filters

  function handleStatusChange(event: ChangeEvent<HTMLInputElement>) {
    toggleStatus(event.target.value as StreamStatus)
  }

  function handlePrivacyChange(event: ChangeEvent<HTMLInputElement>) {
    togglePrivacy(event.target.value as StreamPrivacy)
  }

  function handleStartDateChange(start: string) {
    setScheduledDateRange(start, state.scheduledDateRange.end)
  }

  function handleEndDateChange(end: string) {
    setScheduledDateRange(state.scheduledDateRange.start, end)
  }

  function handleShowCompletedChange(event: ChangeEvent<HTMLInputElement>) {
    setShowCompleted(event.target.checked)
  }

  function renderStatus(status: StreamStatus) {
    return <Checkbox key={status} checked={state.statuses.has(status)} value={status} onChange={handleStatusChange}>{streamStatusLabel[status]}</Checkbox>
  }

  function renderPrivacy(privacy: StreamPrivacy) {
    return <Checkbox key={privacy} checked={state.privacies.has(privacy)} value={privacy} onChange={handlePrivacyChange}>{streamPrivacyLabel[privacy]}</Checkbox>
  }

  return (
    <>
      <CollectionOptions.Group label="Status">
        <CollectionOptions.Grid>
          {statuses.map(renderStatus)}
          <Checkbox checked={state.showCompleted} onChange={handleShowCompletedChange}>Include completed</Checkbox>
        </CollectionOptions.Grid>
      </CollectionOptions.Group>
      <CollectionOptions.Group label="Visibility">
        <CollectionOptions.Grid>{privacies.map(renderPrivacy)}</CollectionOptions.Grid>
      </CollectionOptions.Group>
      <CollectionDateRangeGroup label="Scheduled date" name="stream-scheduled" value={state.scheduledDateRange} onStartChange={handleStartDateChange} onEndChange={handleEndDateChange} />
      <CollectionSortGroup name="stream-sort" items={sortItems} field={state.sortField} direction={state.sortDirection} onSortChange={setSort} />
    </>
  )
}
