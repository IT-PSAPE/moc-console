import type { Broadcast } from "@moc/types/broadcast/broadcast"
import { BROADCAST_KIND_LABELS } from "@moc/types/broadcast/broadcast-constants"
import { ListItemCard } from "@moc/ui/components/display/list-item-card"
import { formatDateTime } from "@moc/utils/date-format"
import { Clock, Playlist } from '@moc/ui/icons'

function formatItemCount(count: number): string {
  return `${count} ${count === 1 ? "item" : "items"}`
}

export function BroadcastItemContent({ broadcast }: { broadcast: Broadcast }) {
  return (
    <ListItemCard.Root>
      <ListItemCard.Content>
        <ListItemCard.Title>{broadcast.title}</ListItemCard.Title>
        {broadcast.description ? <ListItemCard.Subtitle>{broadcast.description}</ListItemCard.Subtitle> : null}
      </ListItemCard.Content>
      <ListItemCard.Trailing>
        <ListItemCard.Meta>
          <ListItemCard.MetaItem icon={<Playlist />}>{`${BROADCAST_KIND_LABELS[broadcast.kind]} · ${formatItemCount(broadcast.items.length)}`}</ListItemCard.MetaItem>
          <ListItemCard.MetaItem icon={<Clock />}>{formatDateTime(broadcast.updatedAt)}</ListItemCard.MetaItem>
        </ListItemCard.Meta>
      </ListItemCard.Trailing>
    </ListItemCard.Root>
  )
}
