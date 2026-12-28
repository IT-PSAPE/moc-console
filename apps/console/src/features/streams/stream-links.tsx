import { CopyMetaRow } from "@/components/copy-meta-row"
import { Button } from "@moc/ui/components/controls/button"
import { ArrowSquareOut as OpenNewWindow, HardDrives, Key, Link } from "@moc/ui/icons"
import type { Stream } from "@moc/types/streams/stream"

type StreamLinksProps = {
  stream: Stream
  /** Where the encoder sends video; only for members who may create streams. */
  canViewStreamKey: boolean
}

export function StreamLinks({ stream, canViewStreamKey }: StreamLinksProps) {
  return (
    <>
      {stream.streamUrl && (
        <CopyMetaRow icon={<Link />} label="YouTube link" value={stream.streamUrl} copyLabel="Copy stream link" valueClassName="text-tertiary">
          <Button.IconLink render={<a href={stream.streamUrl} target="_blank" rel="noopener noreferrer" />} aria-label="Open stream link" variant="ghost" size="sm" icon={<OpenNewWindow />} />
        </CopyMetaRow>
      )}
      {canViewStreamKey && stream.streamKey && <CopyMetaRow icon={<Key />} label="Stream key" value={stream.streamKey} copyLabel="Copy stream key" valueClassName="font-mono" />}
      {canViewStreamKey && stream.ingestionUrl && <CopyMetaRow icon={<HardDrives />} label="Server URL" value={stream.ingestionUrl} copyLabel="Copy server URL" valueClassName="font-mono" />}
    </>
  )
}
