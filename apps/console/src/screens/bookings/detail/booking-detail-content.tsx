import { DetailEditActions } from "@/features/detail-edit-actions"
import { ReturnLink } from "@/components/routing/return-link"
import { ItemDiscussionPanel } from "@/features/item-discussion/item-discussion-panel"
import { useDetailReturn } from "@/hooks/use-detail-return"
import { useCallback, useRef } from "react"
import { useNavigate } from "react-router-dom"
import { Dropdown } from "@moc/ui/components/overlays/dropdown"
import { BookingDialogs } from "@/features/equipment/booking-dialogs"
import { BookingFacts } from "@/features/equipment/booking-facts"
import { BookingItemsSection } from "@/features/equipment/booking-items-section"
import { BookingQuickActionButton } from "@/features/equipment/booking-quick-action-button"
import { BookingThumbnail } from "@/features/equipment/booking-thumbnail"
import { useBookingEditor } from "@/features/equipment/use-booking-editor"
import { UnsavedChangesDialog as UnsavedChangesModal } from "@moc/ui/components/overlays/unsaved-changes-dialog"
import { TopBarActions } from "@/features/topbar"
import { useUnsavedNavigationGuard } from "@/hooks/use-unsaved-navigation-guard"
import { routes } from "@/screens/console-routes"
import { Alert } from "@moc/ui/components/feedback/alert"
import { EditConflictFeedback } from "@moc/ui/components/feedback/edit-conflict-feedback"
import { Button } from "@moc/ui/components/controls/button"
import { Header } from "@moc/ui/components/display/header"
import { Paragraph } from "@moc/ui/components/display/text"
import { DetailPage } from "@moc/ui/components/layout/detail-page"
import { Page } from "@moc/ui/components/layout/page"
import type { Booking } from "@moc/types/equipment"
import { DotsThreeVertical as MoreVert, QrCode as ScanQrCode, Trash } from '@moc/ui/icons'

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
        <DetailPage.Back render={<ReturnLink ref={backRef} to={back.href} />}>{back.label}</DetailPage.Back>
        <TopBarActions>
          {!store.state.isDirty && editor.quickAction.isVisible && editor.meta.canUpdate && <BookingQuickActionButton size="md" label={editor.quickAction.label} pendingLabel={editor.quickAction.pendingLabel} isPending={editor.quickAction.isPending} reason={editor.quickAction.reason} disabled={editor.quickAction.isDisabled} onRun={editor.quickAction.run} />}
          {hasMoreActions && <Dropdown placement="bottom">
            <Dropdown.Trigger><Button.Icon aria-label="More booking actions" variant="secondary" icon={<MoreVert />} /></Dropdown.Trigger>
            <Dropdown.Panel>
              {collection.state.totalCount > 0 && <Dropdown.Item onSelect={collection.actions.openScanner} disabled={!collection.state.canScan || editor.allocation.state.isSaving}>
                <ScanQrCode className="size-4" />
                {collection.state.isComplete ? "All items scanned" : "Scan booking items"}
              </Dropdown.Item>}
              {collection.state.totalCount > 0 && editor.meta.canDelete && <Dropdown.Separator />}
              {editor.meta.canDelete && <Dropdown.Item tone="danger" onSelect={editor.actions.openDelete}>
                <Trash className="size-4" />
                Delete booking
              </Dropdown.Item>}
            </Dropdown.Panel>
          </Dropdown>}
        </TopBarActions>

        <DetailPage.Header>
          <Header.Lead className="flex-row items-center gap-3">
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
          <BookingFacts editor={editor} />
        </DetailPage.Section>

        <DetailPage.Divider />
        <DetailPage.Section><ItemDiscussionPanel kind="booking" itemId={booking.id} /></DetailPage.Section>
        {store.state.isDirty && <DetailEditActions label="Unsaved booking changes" canSave={!store.state.hasConflicts && editor.meta.canEdit} isSaving={store.state.isSaving} onDiscard={editor.actions.discard} onSave={editor.actions.save} saveRef={saveRef} />}
        <UnsavedChangesModal open={guard.state.isBlocked} onSave={editor.meta.canUpdate && !store.state.hasConflicts ? guard.actions.saveAndContinue : undefined} message={store.state.hasConflicts ? "Return to the editor to resolve conflicting edits before saving." : undefined} onDiscard={guard.actions.discardAndContinue} onCancel={guard.actions.cancel} isSaving={store.state.isSaving} error={editor.state.saveError} />
        <BookingDialogs editor={editor} />
    </DetailPage>
  )
}
