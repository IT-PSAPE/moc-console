import { CollectionOptions } from "@moc/ui/components/overlays/collection-options"
import { StreamProviderSection } from "./stream-provider-section"
import type { useStreamFilters } from "./use-stream-filters"
import type { useZoomMeetingFilters } from "./use-zoom-meeting-filters"
import { YouTubeOptionGroups } from "./youtube-option-groups"
import { ZoomOptionGroups } from "./zoom-option-groups"

type StreamsOptionsProps = {
  count: number
  /** Null when YouTube is not connected, which leaves its section out. */
  youtubeFilters: ReturnType<typeof useStreamFilters> | null
  /** Null when Zoom is not connected, which leaves its section out. */
  zoomFilters: ReturnType<typeof useZoomMeetingFilters> | null
}

export function StreamsOptions({ count, youtubeFilters, zoomFilters }: StreamsOptionsProps) {
  const hasChanges = Boolean(youtubeFilters?.hasChanges || zoomFilters?.hasChanges)

  function handleReset() {
    youtubeFilters?.reset()
    zoomFilters?.reset()
  }

  return (
    <CollectionOptions.Root hasChanges={hasChanges} onReset={handleReset}>
      <CollectionOptions.Button aria-label="Stream options" count={count} />
      <CollectionOptions.Panel>
        {youtubeFilters ? <StreamProviderSection provider="youtube" title="YouTube"><YouTubeOptionGroups filters={youtubeFilters} /></StreamProviderSection> : null}
        {zoomFilters ? <StreamProviderSection provider="zoom" title="Zoom"><ZoomOptionGroups filters={zoomFilters} /></StreamProviderSection> : null}
      </CollectionOptions.Panel>
    </CollectionOptions.Root>
  )
}
