import { Badge } from "@moc/ui/components/display/badge"
import { ListItemCard } from "@moc/ui/components/display/list-item-card"
import { streamStatusColor, streamStatusLabel } from "@moc/types/streams/stream-constants"
import type { Stream } from "@moc/types/streams/stream"
import { formatDateTime } from "@moc/utils/date-format"
import { Calendar } from '@moc/ui/icons'
import { ResponsiveDetailAction } from "@/features/responsive-detail-action"
import { routes } from "@/screens/console-routes"
import { StreamProviderIcon } from "./stream-provider-icon"

type StreamListItemProps = {
  stream: Stream
  onSelect: (stream: Stream) => void
}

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
        <ListItemCard.Leading>
          <StreamProviderIcon provider="youtube" className="size-full object-cover" />
        </ListItemCard.Leading>
        <ListItemCard.Content>
          <ListItemCard.Title wrap>{stream.title}</ListItemCard.Title>
          <ListItemCard.Meta>
            <ListItemCard.MetaItem wrap icon={<Calendar />}>{formatDateTime(stream.scheduledStartTime, { fallback: "No schedule" })}</ListItemCard.MetaItem>
            <Badge dot color={streamStatusColor[stream.streamStatus]} label={streamStatusLabel[stream.streamStatus]} />
          </ListItemCard.Meta>
        </ListItemCard.Content>
      </ListItemCard.Root>
    </ResponsiveDetailAction.Card>
  )
}
