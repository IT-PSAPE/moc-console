import { ListItemCard } from "@moc/ui/components/display/list-item-card"
import { streamStatusLabel } from "@moc/types/streams/stream-constants"
import type { Stream } from "@moc/types/streams/stream"
import { formatDateTime } from "@moc/utils/date-format"
import { Calendar, Radio } from '@moc/ui/icons'
import { ResponsiveDetailAction } from "@/features/responsive-detail-action"
import { routes } from "@/screens/console-routes"
import { StreamProviderIcon } from "./stream-provider-icon"

type StreamListItemProps = {
  stream: Stream
  onSelect: (stream: Stream) => void
}

// The provider is named because YouTube streams and Zoom meetings share one list.
// "Scheduled" is the default state and is implied by the date, so only the
// states that differ from it are spelled out.
export function StreamListItem({ stream, onSelect }: StreamListItemProps) {
  function handleActivate() {
    onSelect(stream)
  }

  return (
    <ResponsiveDetailAction.Card
      mobileHref={`/${routes.streams}/stream/${stream.id}`}
      onActivate={handleActivate}
    >
      <ListItemCard.Root>
        <ListItemCard.Content>
          <ListItemCard.Title>{stream.title}</ListItemCard.Title>
          <ListItemCard.Meta>
            <ListItemCard.MetaItem icon={<StreamProviderIcon provider="youtube" decorative />}>YouTube</ListItemCard.MetaItem>
            <ListItemCard.MetaItem icon={<Calendar />}>{formatDateTime(stream.scheduledStartTime, { fallback: "No schedule" })}</ListItemCard.MetaItem>
            {stream.streamStatus !== "created" && <ListItemCard.MetaItem icon={<Radio />}>{streamStatusLabel[stream.streamStatus]}</ListItemCard.MetaItem>}
          </ListItemCard.Meta>
        </ListItemCard.Content>
      </ListItemCard.Root>
    </ResponsiveDetailAction.Card>
  )
}
