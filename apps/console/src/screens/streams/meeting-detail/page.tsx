import { ReturnLink } from "@/components/routing/return-link"
import { ItemDiscussionPanel } from "@/features/item-discussion/item-discussion-panel"
import { useDetailReturn } from "@/hooks/use-detail-return"
import { RequestLinkField } from "@/features/request-links/request-link-field"
import { useParams } from "react-router-dom"
import { Badge } from "@moc/ui/components/display/badge"
import { Paragraph } from "@moc/ui/components/display/text"
import { Section } from "@moc/ui/components/display/section"
import { EmptyState } from "@moc/ui/components/feedback/empty-state"
import { useBreadcrumbOverride } from "@moc/ui/components/navigation/breadcrumb"
import { TopBarActions } from "@/features/topbar"
import { ProviderRecordActions } from "@/features/streams/provider-record-actions"
import { EditMeetingModal } from "@/features/streams/edit-meeting-modal"
import { MeetingFacts } from "@/features/streams/meeting-facts"
import { MeetingLinks } from "@/features/streams/meeting-links"
import { useMeetingDetail } from "@/features/streams/use-meeting-detail"
import { StreamProviderIcon } from "@/features/streams/stream-provider-icon"
import { formatDateTime } from "@moc/utils/date-format"
import { ConfirmationDialog } from "@moc/ui/components/overlays/confirmation-dialog"
import { Page } from "@moc/ui/components/layout/page"
import { DetailPage } from "@moc/ui/components/layout/detail-page"
import { ResourceLoadError } from "@/components/feedback/resource-load-error"
import { DetailLoading } from "@/components/feedback/detail-loading"
import { routes } from "@/screens/console-routes"
import { VideoCamera } from '@moc/ui/icons'

export function MeetingDetailScreen() {
  const back = useDetailReturn(`/${routes.streams}`, "Back to streams")
  const { id } = useParams<{ id: string }>()
  const { state, actions, meta } = useMeetingDetail(id)
  const { meeting, error, isLoading, editOpen, deleteOpen, isDeleting, localDeleteOpen, isRemovingLocal } = state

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

      <DetailPage.Header>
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
          <MeetingFacts meeting={meeting} />
        </div>
      </DetailPage.Section>

      {showLinksSection && (
        <>
          <DetailPage.Divider />
          <DetailPage.Section>
            <Section.Header title="Links & setup" size="sm" />
            <div className="space-y-3">
              <MeetingLinks meeting={meeting} />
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
