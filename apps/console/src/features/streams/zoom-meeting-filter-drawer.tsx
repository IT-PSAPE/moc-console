import { Label } from "@moc/ui/components/display/text"
import { Checkbox } from "@moc/ui/components/form/checkbox"
import { FormField } from "@moc/ui/components/form/form-field"
import { Input } from "@moc/ui/components/form/input"
import { Radio, RadioGroup } from "@moc/ui/components/form/radio"
import { Tabs } from "@moc/ui/components/layout/tabs"
import { FilterDrawer } from "@moc/ui/components/overlays/filter-drawer"
import { zoomRecurrenceLabel } from "@moc/types/streams/zoom-constants"
import type { ZoomRecurrenceType } from "@moc/types/streams/zoom"
import type { ChangeEvent } from "react"
import type { useZoomMeetingFilters } from "./use-zoom-meeting-filters"
import { parseSortValue } from "@/utils/parse-sort-value"

type ZoomMeetingFilterDrawerProps = {
  filters: ReturnType<typeof useZoomMeetingFilters>
}

const recurrenceTypes: ZoomRecurrenceType[] = ["none", "daily", "weekly", "monthly"]

export function ZoomMeetingFilterDrawer({ filters }: ZoomMeetingFilterDrawerProps) {
  const {
    filters: state,
    toggleRecurrenceType,
    setDateRange,
    setShowPast,
    setSort,
    reset,
    hasActiveFilters,
  } = filters

  const sortValue = `${state.sortField}-${state.sortDirection}`

  function handleSortChange(value: string) {
    const [field, direction] = parseSortValue(value)
    setSort(field as Parameters<typeof setSort>[0], direction as Parameters<typeof setSort>[1])
  }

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
    <FilterDrawer hasActiveFilters={hasActiveFilters} onReset={reset}>
          <Tabs defaultTab="filters">
            <Tabs.List>
              <Tabs.Tab value="filters">
                <Label.sm>Filters</Label.sm>
              </Tabs.Tab>
              <Tabs.Tab value="sort">
                <Label.sm>Sort</Label.sm>
              </Tabs.Tab>
            </Tabs.List>
            <Tabs.Panels>
              {/* ── Filters ── */}
              <Tabs.Panel value="filters">
                <FilterDrawer.Group label="Recurrence">
                  <FilterDrawer.Options>
                    {recurrenceTypes.map((type) => (
                      <Checkbox
                        key={type}
                        checked={state.recurrenceTypes.has(type)}
                        value={type}
                        onChange={handleRecurrenceChange}
                      >
                        {zoomRecurrenceLabel[type]}
                      </Checkbox>
                    ))}
                  </FilterDrawer.Options>
                </FilterDrawer.Group>
                <FilterDrawer.Group label="Start date">
                  <FilterDrawer.Options>
                    <FormField label="From" htmlFor="meeting-start-from">
                      <Input
                        id="meeting-start-from"
                        aria-label="Meeting start date from"
                        name="meeting-start-from"
                        type="date"
                        value={state.dateRange.start}
                        onChange={handleStartDateChange}
                      />
                    </FormField>
                    <FormField label="To" htmlFor="meeting-start-to">
                      <Input
                        id="meeting-start-to"
                        aria-label="Meeting start date to"
                        name="meeting-start-to"
                        type="date"
                        value={state.dateRange.end}
                        onChange={handleEndDateChange}
                      />
                    </FormField>
                  </FilterDrawer.Options>
                </FilterDrawer.Group>
                <FilterDrawer.Group label="Past meetings">
                  <div>
                    <Checkbox
                      checked={state.showPast}
                      onChange={handleShowPastChange}
                    >
                      Show past one-time meetings
                    </Checkbox>
                  </div>
                </FilterDrawer.Group>
              </Tabs.Panel>

              {/* ── Sort ── */}
              <Tabs.Panel value="sort">
                <RadioGroup
                  value={sortValue}
                  onValueChange={handleSortChange}
                >
                <FilterDrawer.Group label="Topic">
                  <FilterDrawer.Options>
                    <Radio value="topic-asc">
                      A–Z
                    </Radio>
                    <Radio value="topic-desc">
                      Z–A
                    </Radio>
                  </FilterDrawer.Options>
                </FilterDrawer.Group>
                <FilterDrawer.Group label="Start time">
                  <FilterDrawer.Options>
                    <Radio value="startTime-asc">
                      Earliest first
                    </Radio>
                    <Radio value="startTime-desc">
                      Latest first
                    </Radio>
                  </FilterDrawer.Options>
                </FilterDrawer.Group>
                <FilterDrawer.Group label="Duration">
                  <FilterDrawer.Options>
                    <Radio value="duration-asc">
                      Shortest first
                    </Radio>
                    <Radio value="duration-desc">
                      Longest first
                    </Radio>
                  </FilterDrawer.Options>
                </FilterDrawer.Group>
                <FilterDrawer.Group label="Created date">
                  <FilterDrawer.Options>
                    <Radio value="createdAt-asc">
                      Oldest first
                    </Radio>
                    <Radio value="createdAt-desc">
                      Newest first
                    </Radio>
                  </FilterDrawer.Options>
                </FilterDrawer.Group>
                </RadioGroup>
              </Tabs.Panel>
            </Tabs.Panels>
          </Tabs>
    </FilterDrawer>
  )
}
