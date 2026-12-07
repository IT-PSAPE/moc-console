import { ListItemCard } from "@moc/ui/components/display/list-item-card"
import type { ZoomMeeting } from "@moc/types/streams/zoom"
import { formatDateTime } from "@moc/utils/date-format"
import { Calendar, Clock } from '@moc/ui/icons'
import { ResponsiveDetailAction } from "@/features/responsive-detail-action"
import { routes } from "@/screens/console-routes"
import { StreamProviderIcon } from "./stream-provider-icon"

type MeetingListItemProps = {
  meeting: ZoomMeeting
  onSelect: (meeting: ZoomMeeting) => void
}

function formatDuration(minutes: number): string {
  if (minutes < 60) return `${minutes}m`
  const h = Math.floor(minutes / 60)
  const m = minutes % 60
  return m > 0 ? `${h}h ${m}m` : `${h}h`
}

// Past or upcoming follows from the date, and the recurrence is in the detail
// panel, so the row carries the provider, when and how long.
export function MeetingListItem({ meeting, onSelect }: MeetingListItemProps) {
  function handleActivate() {
    onSelect(meeting)
  }

  return (
    <ResponsiveDetailAction.Card
      mobileHref={`/${routes.streams}/meeting/${meeting.id}`}
      onActivate={handleActivate}
    >
      <ListItemCard.Root>
        <ListItemCard.Content>
          <ListItemCard.Title>{meeting.topic}</ListItemCard.Title>
          <ListItemCard.Meta>
            <ListItemCard.MetaItem icon={<StreamProviderIcon provider="zoom" decorative />}>Zoom</ListItemCard.MetaItem>
            <ListItemCard.MetaItem icon={<Calendar />}>{formatDateTime(meeting.startTime, { timeZone: meeting.timezone, fallback: "No schedule" })}</ListItemCard.MetaItem>
            <ListItemCard.MetaItem icon={<Clock />}>{formatDuration(meeting.duration)}</ListItemCard.MetaItem>
          </ListItemCard.Meta>
        </ListItemCard.Content>
      </ListItemCard.Root>
    </ResponsiveDetailAction.Card>
  )
}
