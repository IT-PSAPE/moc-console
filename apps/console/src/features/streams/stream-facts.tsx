import { Badge } from "@moc/ui/components/display/badge"
import { MetaRow } from "@moc/ui/components/display/meta-row"
import { Paragraph } from "@moc/ui/components/display/text"
import { Calendar, Code, Desktop as Computer, Eye, FilmStrip as MediaVideoList, Gauge as DashboardSpeed, Play, Square, Tag } from "@moc/ui/icons"
import type { Stream } from "@moc/types/streams/stream"
import { latencyPreferenceLabel } from "@moc/types/streams/stream-constants"
import { formatDateTime } from "@moc/utils/date-format"
import type { ReactNode } from "react"

type StreamFactsProps = {
  stream: Stream
  /** The scheduled time as text, or as a field where it can be changed. */
  schedule: ReactNode
}

/** The stream's settings, one row each, for its side panel and its page. */
export function StreamFacts({ stream, schedule }: StreamFactsProps) {
  return (
    <>
      <MetaRow icon={<Calendar />} label="Scheduled">
        {schedule}
      </MetaRow>

      {stream.actualStartTime && (
        <MetaRow icon={<Calendar />} label="Started">
          <Paragraph.sm>{formatDateTime(stream.actualStartTime)}</Paragraph.sm>
        </MetaRow>
      )}

      {stream.actualEndTime && (
        <MetaRow icon={<Calendar />} label="Ended">
          <Paragraph.sm>{formatDateTime(stream.actualEndTime)}</Paragraph.sm>
        </MetaRow>
      )}

      {stream.isForKids && (
        <MetaRow icon={<Eye />} label="Audience">
          <Paragraph.sm>Made for kids</Paragraph.sm>
        </MetaRow>
      )}

      <MetaRow icon={<DashboardSpeed />} label="Latency">
        <Paragraph.sm>{latencyPreferenceLabel[stream.latencyPreference]}</Paragraph.sm>
      </MetaRow>

      <MetaRow icon={<Computer />} label="DVR">
        <Paragraph.sm>{stream.enableDvr ? "Enabled" : "Disabled"}</Paragraph.sm>
      </MetaRow>

      <MetaRow icon={<Code />} label="Embedding">
        <Paragraph.sm>{stream.enableEmbed ? "Allowed" : "Disabled"}</Paragraph.sm>
      </MetaRow>

      <MetaRow icon={<Play />} label="Auto-start">
        <Paragraph.sm>{stream.enableAutoStart ? "On" : "Off"}</Paragraph.sm>
      </MetaRow>

      <MetaRow icon={<Square />} label="Auto-stop">
        <Paragraph.sm>{stream.enableAutoStop ? "On" : "Off"}</Paragraph.sm>
      </MetaRow>

      {stream.tags.length > 0 && (
        <MetaRow icon={<Tag />} label="Tags">
          <div className="flex flex-wrap gap-1">
            {stream.tags.map((tag) => (
              <Badge key={tag} label={tag} />
            ))}
          </div>
        </MetaRow>
      )}

      {stream.playlistId && (
        <MetaRow icon={<MediaVideoList />} label="Playlist">
          <Paragraph.sm className="truncate">{stream.playlistId}</Paragraph.sm>
        </MetaRow>
      )}
    </>
  )
}
