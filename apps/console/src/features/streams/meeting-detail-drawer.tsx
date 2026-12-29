import { ItemDiscussionPanel } from "@/features/item-discussion/item-discussion-panel"
import { RequestLinkField } from "@/features/request-links/request-link-field"
import { SplitPanel } from "@moc/ui/components/layout/split-panel"
import { ConfirmationDialog } from "@moc/ui/components/overlays/confirmation-dialog"
import { Button } from "@moc/ui/components/controls/button"
import { Badge } from "@moc/ui/components/display/badge"
import { Label, Paragraph } from "@moc/ui/components/display/text"
import { Divider } from "@moc/ui/components/display/divider"
import { Section } from "@moc/ui/components/display/section"
import type { ZoomMeeting } from "@moc/types/streams/zoom"
import { formatDateTime } from "@moc/utils/date-format"
import { ArrowsOut as Expand, PencilSimple as EditPencil, Trash, X as Xmark } from '@moc/ui/icons'
import { MeetingFacts } from "./meeting-facts"
import { MeetingLinks } from "./meeting-links"
import { useMeetingDetailDrawer } from "./use-meeting-detail-drawer"
import { StreamProviderIcon } from "./stream-provider-icon"

type MeetingDetailPanelProps = {
  meeting: ZoomMeeting
  onClose: () => void
  onEdit?: (meeting: ZoomMeeting) => void
  onDelete?: (meeting: ZoomMeeting) => Promise<void> | void
}

export function MeetingDetailPanel({ meeting, onClose, onEdit, onDelete }: MeetingDetailPanelProps) {
  const drawer = useMeetingDetailDrawer(meeting, onClose, onEdit, onDelete)
  const isPast = meeting.startTime ? new Date(meeting.startTime) < new Date() : false

  return (
    <>
      <SplitPanel.Header>
        <Button.Icon aria-label="Close meeting" variant="ghost" size="sm" icon={<Xmark />} onClick={drawer.actions.close} />
        <Button.Icon aria-label="Open full page" variant="ghost" size="sm" icon={<Expand />} onClick={drawer.actions.openFullPage} />
        <div className="flex-1" />
        {drawer.meta.canEdit && (
          <Button.Icon aria-label="Edit meeting" variant="ghost" size="sm" icon={<EditPencil />} onClick={drawer.actions.edit} />
        )}
        {drawer.meta.canDelete && (
          <Button.Icon aria-label="Delete Zoom meeting" variant="danger-secondary" size="sm" icon={<Trash />} onClick={drawer.actions.requestDelete} />
        )}
      </SplitPanel.Header>

      <SplitPanel.Content>
        <div className="flex items-start gap-4 landscape:flex-col">
          <span className="flex size-10 shrink-0 items-center justify-center rounded-lg border border-secondary bg-secondary text-quaternary">
            <StreamProviderIcon provider="zoom" decorative className="size-5" />
          </span>
          <div className="flex min-w-0 flex-col gap-1.5">
            <Label.md className="whitespace-normal break-words [overflow-wrap:anywhere]">{meeting.topic}</Label.md>
            <Badge dot label={isPast ? "Past" : "Upcoming"} color={isPast ? "gray" : "green"} />
            <Paragraph.sm className="text-tertiary">{meeting.timezone}</Paragraph.sm>
            <Paragraph.sm className="text-tertiary">{formatDateTime(meeting.startTime, { timeZone: meeting.timezone })}</Paragraph.sm>
          </div>
        </div>

        <RequestLinkField kind="meeting" id={meeting.id} />

        <Divider />

        <Section>
          <Section.Header title="Details" size="sm" />
          <Section.Body className="gap-3">
            <MeetingFacts meeting={meeting} />
          </Section.Body>
        </Section>

        {(meeting.joinUrl || meeting.password) && <>
          <Divider />
          <Section>
            <Section.Header title="Links & setup" size="sm" />
            <Section.Body className="gap-3">
              <MeetingLinks meeting={meeting} />
            </Section.Body>
          </Section>
        </>}

        <Divider />

        <ItemDiscussionPanel kind="meeting" itemId={meeting.id} />
      </SplitPanel.Content>
      <ConfirmationDialog
        open={drawer.state.deleteOpen}
        onOpenChange={drawer.actions.setDeleteOpen}
        title="Delete Zoom meeting?"
        description={`This deletes “${meeting.topic}” from Zoom and removes its local MOC Console record. This action cannot be undone.`}
        confirmLabel="Delete meeting"
        isConfirming={drawer.state.isDeleting}
        onConfirm={drawer.actions.confirmDelete}
      />
    </>
  )
}
