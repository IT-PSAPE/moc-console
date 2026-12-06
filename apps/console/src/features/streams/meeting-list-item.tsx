import { Badge } from "@moc/ui/components/display/badge"
import { ListItemCard } from "@moc/ui/components/display/list-item-card"
import { zoomRecurrenceLabel } from "@moc/types/streams/zoom-constants"
import type { ZoomMeeting } from "@moc/types/streams/zoom"
import { formatDateTime } from "@moc/utils/date-format"
import { Calendar, Clock, Repeat } from '@moc/ui/icons'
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

export function MeetingListItem({ meeting, onSelect }: MeetingListItemProps) {
  const isRecurring = meeting.recurrenceType !== "none"
  const isPast = meeting.startTime ? new Date(meeting.startTime) < new Date() : false

  function handleActivate() {
    onSelect(meeting)
  }

  return (
    <ResponsiveDetailAction.Card
      mobileHref={`/${routes.streams}/meeting/${meeting.id}`}
      onActivate={handleActivate}
    >
      <ListItemCard.Root>
        <ListItemCard.Leading>
          <StreamProviderIcon provider="zoom" className="size-full object-cover" />
        </ListItemCard.Leading>
        <ListItemCard.Content>
          <ListItemCard.Title wrap>{meeting.topic}</ListItemCard.Title>
          <ListItemCard.Meta>
            <ListItemCard.MetaItem wrap icon={<Calendar />}>{formatDateTime(meeting.startTime, { timeZone: meeting.timezone, fallback: "No schedule" })}</ListItemCard.MetaItem>
            <ListItemCard.MetaItem icon={<Clock />}>{formatDuration(meeting.duration)}</ListItemCard.MetaItem>
            {isRecurring && <ListItemCard.MetaItem icon={<Repeat />}>{zoomRecurrenceLabel[meeting.recurrenceType]}</ListItemCard.MetaItem>}
            {meeting.startTime && <Badge dot color={isPast ? "gray" : "green"} label={isPast ? "Past" : "Upcoming"} />}
          </ListItemCard.Meta>
        </ListItemCard.Content>
      </ListItemCard.Root>
    </ResponsiveDetailAction.Card>
  )
}
