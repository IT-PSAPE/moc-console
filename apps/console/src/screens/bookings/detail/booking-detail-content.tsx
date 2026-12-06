import { ItemDiscussionPanel } from "@/features/item-discussion/item-discussion-panel"
import { useDetailReturn } from "@/hooks/use-detail-return"
import { RequestLinkField } from "@/features/request-links/request-link-field"
import { useCallback, useRef } from "react"
import { Link, useNavigate } from "react-router-dom"
import { ConfirmationDialog } from "@moc/ui/components/overlays/confirmation-dialog"
import { Dropdown } from "@moc/ui/components/overlays/dropdown"
import { BookingItemsSection } from "@/features/equipment/booking-items-section"
import { BookingScheduleFields } from "@/features/equipment/booking-schedule-fields"
import { BookingQuickActionButton } from "@/features/equipment/booking-quick-action-button"
import { BookingScanModal } from "@/features/equipment/booking-scan-modal"
import { BookingStatusSelect } from "@/features/equipment/booking-status-select"
import { BookingThumbnail } from "@/features/equipment/booking-thumbnail"
import { useBookingEditor } from "@/features/equipment/use-booking-editor"
import { UnsavedChangesDialog as UnsavedChangesModal } from "@moc/ui/components/overlays/unsaved-changes-dialog"
import { TopBarActions } from "@/features/topbar"
import { useUnsavedNavigationGuard } from "@/hooks/use-unsaved-navigation-guard"
import { routes } from "@/screens/console-routes"
import { Alert } from "@moc/ui/components/feedback/alert"
import { EditConflictFeedback } from "@moc/ui/components/feedback/edit-conflict-feedback"
import { Button } from "@moc/ui/components/controls/button"
import { ButtonGroup } from "@moc/ui/components/controls/button-group"
import { Header } from "@moc/ui/components/display/header"
import { MetaRow } from "@moc/ui/components/display/meta-row"
import { Paragraph } from "@moc/ui/components/display/text"
import { Input } from "@moc/ui/components/form/input"
import { DetailPage } from "@moc/ui/components/layout/detail-page"
import { Page } from "@moc/ui/components/layout/page"
import type { Booking } from "@moc/types/equipment"
import { Clock, ArrowsClockwise as Refresh, DotsThreeVertical as MoreVert, FloppyDisk, QrCode as ScanQrCode, Trash, ArrowCounterClockwise as UndoAction, User } from '@moc/ui/icons'

export function BookingDetailContent({ booking }: { booking: Booking }) {
  const back = useDetailReturn(`/${routes.bookings}`, "Back to bookings")
  const navigate = useNavigate()
  const handleDeleted = useCallback(() => navigate("/bookings"), [navigate])
  const editor = useBookingEditor(booking, handleDeleted)
  const { store, collection } = editor
  const saveRef = useRef<HTMLButtonElement>(null)
  const backRef = useRef<HTMLAnchorElement>(null)
  const guard = useUnsavedNavigationGuard({ isDirty: store.state.isDirty, save: editor.actions.save, discard: editor.actions.discard })
  const draft = store.state.draft
  const hasMoreActions = collection.state.totalCount > 0 || editor.meta.canDelete

  return (
    <DetailPage>
        <DetailPage.Back render={<Link ref={backRef} to={back.href} />}>{back.label}</DetailPage.Back>
        <TopBarActions>
          {!store.state.isDirty && editor.quickAction.isVisible && editor.meta.canUpdate && <BookingQuickActionButton size="md" label={editor.quickAction.label} pendingLabel={editor.quickAction.pendingLabel} isPending={editor.quickAction.isPending} reason={editor.quickAction.reason} disabled={editor.quickAction.isDisabled} onRun={editor.quickAction.run} />}
          {store.state.isDirty && (
            <ButtonGroup aria-label="Unsaved booking changes">
              <Button variant="ghost" icon={<UndoAction />} onClick={editor.actions.discard} disabled={store.state.isSaving}>Discard</Button>
              <Button icon={<FloppyDisk />} ref={saveRef} onClick={editor.actions.save} disabled={store.state.isSaving || store.state.hasConflicts || !editor.meta.canEdit}>{store.state.isSaving ? "Saving…" : "Save"}</Button>
            </ButtonGroup>
          )}
          {hasMoreActions && <Dropdown placement="bottom">
            <Dropdown.Trigger><Button.Icon aria-label="More booking actions" variant="secondary" icon={<MoreVert />} /></Dropdown.Trigger>
            <Dropdown.Panel>
              {collection.state.totalCount > 0 && <Dropdown.Item onSelect={collection.actions.openScanner} disabled={!collection.state.canScan || editor.allocation.state.isSaving}>
                <ScanQrCode className="size-4" />
                {collection.state.isComplete ? "All items scanned" : "Scan booking items"}
              </Dropdown.Item>}
              {collection.state.totalCount > 0 && editor.meta.canDelete && <Dropdown.Separator />}
              {editor.meta.canDelete && <Dropdown.Item onSelect={editor.actions.openDelete} className="text-error">
                <Trash className="size-4" />
                Delete booking
              </Dropdown.Item>}
            </Dropdown.Panel>
          </Dropdown>}
        </TopBarActions>

        <DetailPage.Header>
          <Header.Lead className="gap-3">
            <BookingThumbnail />
            <div className="min-w-0">
              <Page.Title className="whitespace-normal [overflow-wrap:anywhere]">{draft.title}</Page.Title>
              <Paragraph.sm className="text-tertiary">{draft.trackingCode}</Paragraph.sm>
            </div>
          </Header.Lead>
        </DetailPage.Header>

        <EditConflictFeedback {...editor.state.conflictFeedback} className="mx-page-gutter" focusOnResolved={store.state.isDirty ? saveRef : backRef} />
        {editor.state.saveError && <Alert {...editor.state.saveError} variant="error" className="mx-page-gutter" />}

        <DetailPage.Section><BookingItemsSection booking={draft} allocation={editor.allocation} scannedItemIds={collection.state.scannedItemIds} /></DetailPage.Section>
        <DetailPage.Divider />
        <DetailPage.Section className="space-y-3">
          <MetaRow icon={<Refresh />} label="Status"><BookingStatusSelect status={draft.status} onSelectStatus={editor.actions.selectStatus} disabled={!editor.meta.canEdit} disableCheckout={editor.state.disableCheckoutStatus} /></MetaRow>
          <MetaRow icon={<User />} label="Booked by"><Input disabled={!editor.meta.canEdit} aria-label="Booked by" name="booked-by" autoComplete="name" type="text" value={draft.bookedBy} onChange={editor.actions.changeBookedBy} style="ghost" /></MetaRow>
          <BookingScheduleFields
            schedule={editor.state.schedule}
            disabled={!editor.meta.canEdit}
          />
          <MetaRow icon={<Clock />} label="Duration"><Paragraph.sm>{draft.duration}</Paragraph.sm></MetaRow>
          <RequestLinkField kind="booking" id={booking.id} />
        </DetailPage.Section>

        <DetailPage.Divider />
        <DetailPage.Section><ItemDiscussionPanel kind="booking" itemId={booking.id} /></DetailPage.Section>
        <UnsavedChangesModal open={guard.state.isBlocked} onSave={editor.meta.canUpdate && !store.state.hasConflicts ? guard.actions.saveAndContinue : undefined} message={store.state.hasConflicts ? "Return to the editor to resolve conflicting edits before saving." : undefined} onDiscard={guard.actions.discardAndContinue} onCancel={guard.actions.cancel} isSaving={store.state.isSaving} error={editor.state.saveError} />
        <ConfirmationDialog {...editor.deleteDialog} />
        <ConfirmationDialog {...editor.reviewDialog} />
        <BookingScanModal
          open={collection.state.isOpen}
          isStarting={collection.state.isStarting}
          isSupported={collection.state.isSupported}
          error={collection.state.error}
          scannedCount={collection.state.scannedCount}
          totalCount={collection.state.totalCount}
          manualCode={collection.state.manualCode}
          checkOut={editor.scanCheckOut}
          onClose={collection.actions.closeScanner}
          onManualCodeChange={collection.actions.setManualCode}
          onManualCodeSubmit={collection.actions.submitManualCode}
          videoRef={collection.meta.videoRef}
        />
    </DetailPage>
  )
}
