import { Label } from "@moc/ui/components/display/text"
import { Tabs } from "@moc/ui/components/layout/tabs"
import { FilterDrawer } from "@moc/ui/components/overlays/filter-drawer"
import { StreamProviderSection } from "./stream-provider-section"
import type { useStreamFilters } from "./use-stream-filters"
import type { useZoomMeetingFilters } from "./use-zoom-meeting-filters"
import { YouTubeFilterGroups } from "./youtube-filter-groups"
import { YouTubeSortGroups } from "./youtube-sort-groups"
import { ZoomFilterGroups } from "./zoom-filter-groups"
import { ZoomSortGroups } from "./zoom-sort-groups"

type StreamsFilterDrawerProps = {
  /** Null when YouTube is not connected, which leaves its section out. */
  youtubeFilters: ReturnType<typeof useStreamFilters> | null
  /** Null when Zoom is not connected, which leaves its section out. */
  zoomFilters: ReturnType<typeof useZoomMeetingFilters> | null
}

export function StreamsFilterDrawer({ youtubeFilters, zoomFilters }: StreamsFilterDrawerProps) {
  const hasActiveFilters = Boolean(youtubeFilters?.hasActiveFilters || zoomFilters?.hasActiveFilters)

  function handleReset() {
    youtubeFilters?.reset()
    zoomFilters?.reset()
  }

  return (
    <FilterDrawer hasActiveFilters={hasActiveFilters} onReset={handleReset}>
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
          <Tabs.Panel value="filters">
            {youtubeFilters ? <StreamProviderSection provider="youtube" title="YouTube"><YouTubeFilterGroups filters={youtubeFilters} /></StreamProviderSection> : null}
            {zoomFilters ? <StreamProviderSection provider="zoom" title="Zoom"><ZoomFilterGroups filters={zoomFilters} /></StreamProviderSection> : null}
          </Tabs.Panel>
          <Tabs.Panel value="sort">
            {youtubeFilters ? <StreamProviderSection provider="youtube" title="YouTube"><YouTubeSortGroups filters={youtubeFilters} /></StreamProviderSection> : null}
            {zoomFilters ? <StreamProviderSection provider="zoom" title="Zoom"><ZoomSortGroups filters={zoomFilters} /></StreamProviderSection> : null}
          </Tabs.Panel>
        </Tabs.Panels>
      </Tabs>
    </FilterDrawer>
  )
}
