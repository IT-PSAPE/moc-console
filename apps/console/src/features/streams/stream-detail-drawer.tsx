import { ItemDiscussionPanel } from "@/features/item-discussion/item-discussion-panel"
import { RequestLinkField } from "@/features/request-links/request-link-field"
import { SplitPanel } from "@moc/ui/components/layout/split-panel"
import { ConfirmationDialog } from "@moc/ui/components/overlays/confirmation-dialog"
import { Button } from "@moc/ui/components/controls/button"
import { Badge } from "@moc/ui/components/display/badge"
import { Label, Paragraph } from "@moc/ui/components/display/text"
import { Divider } from "@moc/ui/components/display/divider"
import { Section } from "@moc/ui/components/display/section"
import { streamStatusColor, streamStatusLabel, streamPrivacyLabel } from "@moc/types/streams/stream-constants"
import type { Stream } from "@moc/types/streams/stream"
import { formatDateTime } from "@moc/utils/date-format"
import { ArrowsOut as Expand, PencilSimple as EditPencil, Trash, X as Xmark } from '@moc/ui/icons'
import { StreamFacts } from "./stream-facts"
import { StreamLinks } from "./stream-links"
import { useStreamDetailDrawer } from "./use-stream-detail-drawer"

type StreamDetailPanelProps = {
  stream: Stream
  onClose: () => void
  onEdit?: (stream: Stream) => void
  onDelete?: (stream: Stream) => Promise<void> | void
}

export function StreamDetailPanel({ stream, onClose, onEdit, onDelete }: StreamDetailPanelProps) {
  const drawer = useStreamDetailDrawer(stream, onClose, onEdit, onDelete)
  const showLinksSection = Boolean(stream.streamUrl) || (drawer.meta.canViewStreamKey && Boolean(stream.streamKey))

  return (
    <>
      <SplitPanel.Header>
        <Button.Icon aria-label="Close stream" variant="ghost" size="sm" icon={<Xmark />} onClick={drawer.actions.close} />
        <Button.Icon aria-label="Open full page" variant="ghost" size="sm" icon={<Expand />} onClick={drawer.actions.openFullPage} />
        <div className="flex-1" />
        {drawer.meta.canEdit && (
          <Button.Icon aria-label="Edit stream" variant="ghost" size="sm" icon={<EditPencil />} onClick={drawer.actions.edit} />
        )}
        {drawer.meta.canDelete && (
          <Button.Icon aria-label="Delete YouTube broadcast" variant="danger-secondary" size="sm" icon={<Trash />} onClick={drawer.actions.requestDelete} />
        )}
      </SplitPanel.Header>

      <SplitPanel.Content>
        <div className="flex items-start gap-4 landscape:flex-col">
          {stream.thumbnailUrl && (
            <img
              src={stream.thumbnailUrl}
              alt={stream.title}
              width="160"
              height="90"
              className="w-40 aspect-video shrink-0 rounded-lg border border-secondary object-cover landscape:w-full landscape:max-w-xs"
            />
          )}
          <div className="flex min-w-0 flex-col gap-1.5">
            <Label.md className="whitespace-normal break-words [overflow-wrap:anywhere]">{stream.title}</Label.md>
            <Badge dot label={streamStatusLabel[stream.streamStatus]} color={streamStatusColor[stream.streamStatus]} />
            <Paragraph.sm className="text-tertiary">{streamPrivacyLabel[stream.privacyStatus]}</Paragraph.sm>
            <Paragraph.sm className="text-tertiary">{formatDateTime(stream.scheduledStartTime)}</Paragraph.sm>
          </div>
        </div>

        <RequestLinkField kind="stream" id={stream.id} />

        <Divider />

        <Section>
          <Section.Header title="Details" size="sm" />
          <Section.Body className="gap-3">
            <StreamFacts stream={stream} schedule={<Paragraph.sm>{formatDateTime(stream.scheduledStartTime)}</Paragraph.sm>} />
          </Section.Body>
        </Section>

        {showLinksSection && <>
          <Divider />
          <Section>
            <Section.Header title="Links & setup" size="sm" />
            <Section.Body className="gap-3">
              <StreamLinks stream={stream} canViewStreamKey={drawer.meta.canViewStreamKey} />
            </Section.Body>
          </Section>
        </>}

        <Divider />

        <ItemDiscussionPanel kind="stream" itemId={stream.id} />
      </SplitPanel.Content>
      <ConfirmationDialog
        open={drawer.state.deleteOpen}
        onOpenChange={drawer.actions.setDeleteOpen}
        title="Delete YouTube broadcast?"
        description={`This permanently deletes “${stream.title}” from YouTube and removes its local MOC Console record. This action cannot be undone.`}
        confirmLabel="Delete broadcast"
        isConfirming={drawer.state.isDeleting}
        onConfirm={drawer.actions.confirmDelete}
      />
    </>
  )
}
