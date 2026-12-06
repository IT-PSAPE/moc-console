import { Radio, RadioGroup } from "@moc/ui/components/form/radio"
import { FilterDrawer } from "@moc/ui/components/overlays/filter-drawer"
import type { useZoomMeetingFilters } from "./use-zoom-meeting-filters"
import { parseSortValue } from "@/utils/parse-sort-value"

type ZoomSortGroupsProps = {
  filters: ReturnType<typeof useZoomMeetingFilters>
}

export function ZoomSortGroups({ filters }: ZoomSortGroupsProps) {
  const { filters: state, setSort } = filters
  const sortValue = `${state.sortField}-${state.sortDirection}`

  function handleSortChange(value: string) {
    const [field, direction] = parseSortValue(value)
    setSort(field as Parameters<typeof setSort>[0], direction as Parameters<typeof setSort>[1])
  }

  return (
    <RadioGroup value={sortValue} onValueChange={handleSortChange}>
      <FilterDrawer.Group label="Topic">
        <FilterDrawer.Options>
          <Radio value="topic-asc">A–Z</Radio>
          <Radio value="topic-desc">Z–A</Radio>
        </FilterDrawer.Options>
      </FilterDrawer.Group>
      <FilterDrawer.Group label="Start time">
        <FilterDrawer.Options>
          <Radio value="startTime-asc">Earliest first</Radio>
          <Radio value="startTime-desc">Latest first</Radio>
        </FilterDrawer.Options>
      </FilterDrawer.Group>
      <FilterDrawer.Group label="Duration">
        <FilterDrawer.Options>
          <Radio value="duration-asc">Shortest first</Radio>
          <Radio value="duration-desc">Longest first</Radio>
        </FilterDrawer.Options>
      </FilterDrawer.Group>
      <FilterDrawer.Group label="Created date">
        <FilterDrawer.Options>
          <Radio value="createdAt-asc">Oldest first</Radio>
          <Radio value="createdAt-desc">Newest first</Radio>
        </FilterDrawer.Options>
      </FilterDrawer.Group>
    </RadioGroup>
  )
}
