import { Badge } from "@moc/ui/components/display/badge"
import { MetaRow } from "@moc/ui/components/display/meta-row"
import { Paragraph } from "@moc/ui/components/display/text"
import { Calendar, ChatCircle as ChatBubble, Clock, Globe as Internet, Microphone, Repeat, ShieldCheck } from "@moc/ui/icons"
import type { ZoomMeeting } from "@moc/types/streams/zoom"
import { zoomRecurrenceLabel } from "@moc/types/streams/zoom-constants"
import { formatDateTime, formatDuration } from "@moc/utils/date-format"

/** The meeting's settings, one row each, for its side panel and its page. */
export function MeetingFacts({ meeting }: { meeting: ZoomMeeting }) {
  return (
    <>
      <MetaRow icon={<Calendar />} label="Start">
        <Paragraph.sm>{formatDateTime(meeting.startTime, { timeZone: meeting.timezone })}</Paragraph.sm>
      </MetaRow>

      <MetaRow icon={<Clock />} label="Duration">
        <Paragraph.sm>{formatDuration(meeting.duration)}</Paragraph.sm>
      </MetaRow>

      <MetaRow icon={<Internet />} label="Timezone">
        <Paragraph.sm>{meeting.timezone}</Paragraph.sm>
      </MetaRow>

      {meeting.recurrenceType !== "none" && (
        <MetaRow icon={<Repeat />} label="Recurrence">
          <Badge label={zoomRecurrenceLabel[meeting.recurrenceType]} color="blue" />
        </MetaRow>
      )}

      <MetaRow icon={<ShieldCheck />} label="Waiting room">
        <Paragraph.sm>{meeting.waitingRoom ? "Enabled" : "Disabled"}</Paragraph.sm>
      </MetaRow>

      <MetaRow icon={<Microphone />} label="Mute on entry">
        <Paragraph.sm>{meeting.muteOnEntry ? "On" : "Off"}</Paragraph.sm>
      </MetaRow>

      <MetaRow icon={<ChatBubble />} label="Continuous chat">
        <Paragraph.sm>{meeting.continuousChat ? "Enabled" : "Disabled"}</Paragraph.sm>
      </MetaRow>
    </>
  )
}
