import { Radio, RadioGroup } from "@moc/ui/components/form/radio"
import { FilterDrawer } from "@moc/ui/components/overlays/filter-drawer"
import type { useStreamFilters } from "./use-stream-filters"
import { parseSortValue } from "@/utils/parse-sort-value"

type YouTubeSortGroupsProps = {
  filters: ReturnType<typeof useStreamFilters>
}

export function YouTubeSortGroups({ filters }: YouTubeSortGroupsProps) {
  const { filters: state, setSort } = filters
  const sortValue = `${state.sortField}-${state.sortDirection}`

  function handleSortChange(value: string) {
    const [field, direction] = parseSortValue(value)
    setSort(field as Parameters<typeof setSort>[0], direction as Parameters<typeof setSort>[1])
  }

  return (
    <RadioGroup value={sortValue} onValueChange={handleSortChange}>
      <FilterDrawer.Group label="Title">
        <FilterDrawer.Options>
          <Radio value="title-asc">A–Z</Radio>
          <Radio value="title-desc">Z–A</Radio>
        </FilterDrawer.Options>
      </FilterDrawer.Group>
      <FilterDrawer.Group label="Scheduled date">
        <FilterDrawer.Options>
          <Radio value="scheduledStartTime-asc">Earliest first</Radio>
          <Radio value="scheduledStartTime-desc">Latest first</Radio>
        </FilterDrawer.Options>
      </FilterDrawer.Group>
      <FilterDrawer.Group label="Created date">
        <FilterDrawer.Options>
          <Radio value="createdAt-asc">Oldest first</Radio>
          <Radio value="createdAt-desc">Newest first</Radio>
        </FilterDrawer.Options>
      </FilterDrawer.Group>
      <FilterDrawer.Group label="Status">
        <FilterDrawer.Options>
          <Radio value="status-asc">A–Z</Radio>
          <Radio value="status-desc">Z–A</Radio>
        </FilterDrawer.Options>
      </FilterDrawer.Group>
    </RadioGroup>
  )
}
