import { ReturnLink } from "@/components/routing/return-link"
import { ItemDiscussionPanel } from "@/features/item-discussion/item-discussion-panel"
import { useDetailReturn } from "@/hooks/use-detail-return"
import { RequestLinkField } from "@/features/request-links/request-link-field"
import { useParams } from "react-router-dom"
import { Badge } from "@moc/ui/components/display/badge"
import { Button } from "@moc/ui/components/controls/button"
import { Paragraph } from "@moc/ui/components/display/text"
import { MetaRow } from "@moc/ui/components/display/meta-row"
import { Section } from "@moc/ui/components/display/section"
import { EmptyState } from "@moc/ui/components/feedback/empty-state"
import { useBreadcrumbOverride } from "@moc/ui/components/navigation/breadcrumb"
import { TopBarActions } from "@/features/topbar"
import { ProviderRecordActions } from "@/features/streams/provider-record-actions"
import { EditMeetingModal } from "@/features/streams/edit-meeting-modal"
import { useMeetingDetail } from "@/features/streams/use-meeting-detail"
import { StreamProviderIcon } from "@/features/streams/stream-provider-icon"
import { zoomRecurrenceLabel } from "@moc/types/streams/zoom-constants"
import { formatDateTime } from "@moc/utils/date-format"
import { ConfirmationDialog } from "@moc/ui/components/overlays/confirmation-dialog"
import { Page } from "@moc/ui/components/layout/page"
import { DetailPage } from "@moc/ui/components/layout/detail-page"
import { ResourceLoadError } from "@/components/feedback/resource-load-error"
import { DetailLoading } from "@/components/feedback/detail-loading"
import { routes } from "@/screens/console-routes"
import { Calendar, Check, Clock, Copy, ArrowSquareOut as OpenNewWindow, Globe as Internet, Key, Link as LinkIcon, ChatCircle as ChatBubble, Microphone, Repeat, ShieldCheck, VideoCamera } from '@moc/ui/icons'

function formatDuration(minutes: number): string {
  if (minutes < 60) return `${minutes} minutes`
  const h = Math.floor(minutes / 60)
  const m = minutes % 60
  return m > 0 ? `${h}h ${m}m` : `${h} hour${h > 1 ? "s" : ""}`
}

export function MeetingDetailScreen() {
  const back = useDetailReturn(`/${routes.streams}`, "Back to streams")
  const { id } = useParams<{ id: string }>()
  const { state, actions, meta } = useMeetingDetail(id)
  const { meeting, error, isLoading, editOpen, deleteOpen, isDeleting, localDeleteOpen, isRemovingLocal, copiedField } = state

  useBreadcrumbOverride(id ?? "", meeting?.topic)
  useBreadcrumbOverride("meeting", "Meeting")

  function handleOpenEdit() {
    actions.setEditOpen(true)
  }

  function handleOpenDelete() {
    actions.setDeleteOpen(true)
  }

  function handleOpenLocalDelete() {
    actions.setLocalDeleteOpen(true)
  }

  if (isLoading) return <DetailLoading fallbackHref={`/${routes.streams}`} fallbackLabel="Back to streams" />;

  if (error) {
    return <Page><Page.Content width="standard"><ResourceLoadError title="Couldn't load meeting" error={error} onRetry={actions.retry} /></Page.Content></Page>
  }

  if (!meeting) {
    return (
      <Page><Page.Content width="standard">
        <EmptyState headingLevel="h1" icon={<VideoCamera />} title="Meeting not found" />
      </Page.Content></Page>
    )
  }

  const isPast = meeting.startTime ? new Date(meeting.startTime) < new Date() : false
  const showLinksSection = Boolean(meeting.joinUrl) || Boolean(meeting.password)

  return (
    <DetailPage>
      <DetailPage.Back render={<ReturnLink to={back.href} />}>{back.label}</DetailPage.Back>
      <TopBarActions>
        <ProviderRecordActions
          recordLabel="meeting"
          editAction={meta.canEdit ? { label: "Edit", onSelect: handleOpenEdit } : undefined}
          remoteDeleteAction={meta.canDelete ? { label: "Delete Zoom meeting", onSelect: handleOpenDelete } : undefined}
          localRemoveAction={meta.canCleanupLocal ? { label: "Remove local Console record", onSelect: handleOpenLocalDelete } : undefined}
        />
      </TopBarActions>

      <DetailPage.Header className="pt-8">
        <div className="flex w-full items-start gap-4 landscape:flex-col">
          <span className="flex size-10 shrink-0 items-center justify-center rounded-lg border border-secondary bg-secondary text-quaternary">
            <StreamProviderIcon provider="zoom" decorative className="size-5" />
          </span>
          <div className="flex min-w-0 flex-col gap-1.5">
            <Page.Title className="w-full min-w-0 whitespace-normal break-words [overflow-wrap:anywhere]">{meeting.topic}</Page.Title>
            <Badge dot label={isPast ? "Past" : "Upcoming"} color={isPast ? "gray" : "green"} />
            <Paragraph.sm className="text-tertiary">{meeting.timezone}</Paragraph.sm>
            <Paragraph.sm className="text-tertiary">{formatDateTime(meeting.startTime, { timeZone: meeting.timezone })}</Paragraph.sm>
          </div>
        </div>
      </DetailPage.Header>

      <DetailPage.Section><RequestLinkField kind="meeting" id={meeting.id} /></DetailPage.Section>

      <DetailPage.Divider />
      <DetailPage.Section>
        <Section.Header title="Details" size="sm" />
        <div className="space-y-3">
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
        </div>
      </DetailPage.Section>

      {showLinksSection && (
        <>
          <DetailPage.Divider />
          <DetailPage.Section>
            <Section.Header title="Links & setup" size="sm" />
            <div className="space-y-3">
              {meeting.joinUrl && (
                <MetaRow icon={<LinkIcon />} label="Join link">
                  <div className="flex items-center gap-1 min-w-0">
                    <Paragraph.sm className="text-tertiary truncate flex-1">{meeting.joinUrl}</Paragraph.sm>
                    <Button.Icon
                      aria-label="Copy join link"
                      variant="ghost"
                      size="sm"
                      icon={copiedField === "join" ? <Check className="text-success" /> : <Copy />}
                      onClick={actions.copyJoinUrl}
                    />
                    <Button.IconLink render={<a href={meeting.joinUrl} target="_blank" rel="noopener noreferrer" />} aria-label="Open join link" variant="ghost" size="sm" icon={<OpenNewWindow />} />
                  </div>
                </MetaRow>
              )}

              {meeting.password && (
                <MetaRow icon={<Key />} label="Passcode">
                  <div className="flex items-center gap-1 min-w-0">
                    <Paragraph.sm className="font-mono">{meeting.password}</Paragraph.sm>
                    <Button.Icon
                      aria-label="Copy passcode"
                      variant="ghost"
                      size="sm"
                      icon={copiedField === "pass" ? <Check className="text-success" /> : <Copy />}
                      onClick={actions.copyPassword}
                    />
                  </div>
                </MetaRow>
              )}
            </div>
          </DetailPage.Section>
        </>
      )}

      <DetailPage.Divider />
      <DetailPage.Section><ItemDiscussionPanel kind="meeting" itemId={meeting.id} /></DetailPage.Section>

      <EditMeetingModal
        open={editOpen}
        onOpenChange={actions.setEditOpen}
        onSubmit={actions.update}
        meeting={meeting}
      />

      <ConfirmationDialog
        open={deleteOpen}
        onOpenChange={actions.setDeleteOpen}
        title="Delete Zoom meeting?"
        description={`This deletes “${meeting.topic}” from Zoom and removes its local MOC Console record. This action cannot be undone.`}
        confirmLabel="Delete meeting"
        isConfirming={isDeleting}
        onConfirm={actions.remove}
      />
      <ConfirmationDialog
        open={localDeleteOpen}
        onOpenChange={actions.setLocalDeleteOpen}
        title="Remove local meeting record?"
        description={`This removes only “${meeting.topic}” from MOC Console. The Zoom meeting will remain in Zoom.`}
        confirmLabel="Remove local record"
        isConfirming={isRemovingLocal}
        onConfirm={actions.removeLocal}
      />
    </DetailPage>
  )
}
