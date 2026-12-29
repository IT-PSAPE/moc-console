import { CopyMetaRow } from "@/components/copy-meta-row"
import { Button } from "@moc/ui/components/controls/button"
import { ArrowSquareOut as OpenNewWindow, Key, Link } from "@moc/ui/icons"
import type { ZoomMeeting } from "@moc/types/streams/zoom"

export function MeetingLinks({ meeting }: { meeting: ZoomMeeting }) {
  return (
    <>
      {meeting.joinUrl && (
        <CopyMetaRow icon={<Link />} label="Join link" value={meeting.joinUrl} copyLabel="Copy join link" valueClassName="text-tertiary">
          <Button.IconLink render={<a href={meeting.joinUrl} target="_blank" rel="noopener noreferrer" />} aria-label="Open join link" variant="ghost" size="sm" icon={<OpenNewWindow />} />
        </CopyMetaRow>
      )}
      {meeting.password && <CopyMetaRow icon={<Key />} label="Passcode" value={meeting.password} copyLabel="Copy passcode" valueClassName="font-mono" />}
    </>
  )
}
