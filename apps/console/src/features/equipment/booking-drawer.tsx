import { ItemDiscussionPanel } from "@/features/item-discussion/item-discussion-panel"
import { Drawer, useDrawer } from "@moc/ui/components/overlays/drawer";
import { Button } from "@moc/ui/components/controls/button";
import { Divider } from "@moc/ui/components/display/divider";
import { Label } from "@moc/ui/components/display/text";
import { UnsavedChangesDialog as UnsavedChangesModal } from "@moc/ui/components/overlays/unsaved-changes-dialog"
import { useBookingEditor } from "./use-booking-editor";
import { BookingDialogs } from "./booking-dialogs";
import { BookingFacts } from "./booking-facts";
import { BookingItemsSection } from "./booking-items-section";
import { BookingQuickActionButton } from "./booking-quick-action-button";
import { BookingThumbnail } from "./booking-thumbnail";
import type { Booking } from "@moc/types/equipment";
import { ArrowsOut as Expand, QrCode as ScanQrCode, Trash, X as Xmark } from '@moc/ui/icons';
import { useRef, type RefObject } from "react";
import { useDrawerClose } from "@/hooks/use-drawer-close";
import { useDrawerEditorGuard } from "@/hooks/use-drawer-editor-guard";
import { Alert } from "@moc/ui/components/feedback/alert";
import { EditConflictFeedback } from "@moc/ui/components/feedback/edit-conflict-feedback";
import { SplitPanel } from "@moc/ui/components/layout/split-panel";

export type BookingDrawerProps = {
  booking: Booking;
  onBookingClose?: () => void;
  isDirtyRef?: RefObject<boolean>;
  requestCloseRef?: RefObject<(() => void) | null>;
};

export function BookingDrawer({ booking, onBookingClose, isDirtyRef, requestCloseRef }: BookingDrawerProps) {
  return (
    <Drawer.Portal>
      <Drawer.Backdrop />
      <Drawer.Panel aria-label="Booking details" className="max-w-lg">
        <BookingDrawerContent
          booking={booking}
          onBookingClose={onBookingClose}
          isDirtyRef={isDirtyRef}
          requestCloseRef={requestCloseRef}
        />
      </Drawer.Panel>
    </Drawer.Portal>
  );
}

function BookingDrawerContent({ booking, onBookingClose, isDirtyRef, requestCloseRef }: BookingDrawerProps) {
  const { state: drawerState } = useDrawer();
  const closeDrawer = useDrawerClose(onBookingClose);

  return <BookingPanelContent booking={booking} open={drawerState.isOpen} onClose={closeDrawer} isDirtyRef={isDirtyRef} requestCloseRef={requestCloseRef} />;
}

type BookingPanelContentProps = Omit<BookingDrawerProps, "onBookingClose"> & {
  onClose: () => void;
  open: boolean;
};

export function BookingPanelContent({ booking, open, onClose, isDirtyRef, requestCloseRef }: BookingPanelContentProps) {
  const editor = useBookingEditor(booking, onClose);
  const { store, collection } = editor;

  const saveRef = useRef<HTMLButtonElement>(null)
  const closeRef = useRef<HTMLButtonElement>(null)
  const guard = useDrawerEditorGuard({ close: onClose, discard: editor.actions.discard, href: `/bookings/${booking.id}`, isDirty: store.state.isDirty, isDirtyRef, requestCloseRef, save: editor.actions.save });

  const draft = store.state.draft;

  return (
    <>
      <SplitPanel.Header>
        <Button.Icon ref={closeRef} aria-label="Close booking" variant="ghost" size="sm" icon={<Xmark />} onClick={guard.actions.requestClose} />
        <Button.Icon variant="ghost" size="sm" icon={<Expand />} onClick={guard.actions.openFullPage} aria-label="Open full page" />
        <div className="flex-1" />
        {editor.quickAction.isVisible && editor.meta.canUpdate && <BookingQuickActionButton label={editor.quickAction.label} pendingLabel={editor.quickAction.pendingLabel} isPending={editor.quickAction.isPending} reason={editor.quickAction.reason} disabled={editor.quickAction.isDisabled} onRun={editor.quickAction.run} />}
        <Button.Icon
          variant="secondary"
          size="sm"
          aria-label={collection.state.isComplete ? "All items scanned" : "Scan booking items"}
          disabled={!collection.state.canScan || editor.allocation.state.isSaving}
          icon={<ScanQrCode />}
          onClick={collection.actions.openScanner}
        />
        {editor.meta.canDelete && <Button.Icon aria-label="Delete booking" variant="danger-secondary" size="sm" icon={<Trash />} onClick={editor.actions.openDelete} />}
      </SplitPanel.Header>

      <SplitPanel.Content>
        {/* Header — title is owned by the requester, so display only. */}
        <div className="flex min-w-0 items-center gap-3">
          <BookingThumbnail />
          <div className="min-w-0">
            <Label.md className="block whitespace-normal [overflow-wrap:anywhere]">{draft.title}</Label.md>
          </div>
        </div>

        <EditConflictFeedback {...editor.state.conflictFeedback} focusOnResolved={store.state.isDirty ? saveRef : closeRef} />

        <BookingItemsSection booking={draft} allocation={editor.allocation} scannedItemIds={collection.state.scannedItemIds} />
        <Divider />
        <div className="space-y-3">
          <BookingFacts editor={editor} />
        </div>

        <Divider />
        <ItemDiscussionPanel kind="booking" itemId={booking.id} enabled={open} />
      </SplitPanel.Content>

      {store.state.isDirty && (
        <SplitPanel.Footer feedback={editor.state.saveError && <Alert {...editor.state.saveError} variant="error" />}>
          <Button variant="secondary" onClick={editor.actions.discard} disabled={store.state.isSaving}>Discard</Button>
          <Button ref={saveRef} onClick={editor.actions.save} disabled={store.state.isSaving || store.state.hasConflicts || !editor.meta.canEdit}>
            {store.state.isSaving ? "Saving…" : "Save"}
          </Button>
        </SplitPanel.Footer>
      )}

      <UnsavedChangesModal
        open={guard.state.isPromptOpen}
        onSave={editor.meta.canUpdate && !store.state.hasConflicts ? guard.actions.saveAndClose : undefined}
        message={store.state.hasConflicts ? "Return to the editor to resolve conflicting edits before saving." : undefined}
        onDiscard={guard.actions.discardAndClose}
        onCancel={guard.actions.cancel}
        isSaving={store.state.isSaving}
        error={editor.state.saveError}
      />

      <BookingDialogs editor={editor} />
    </>
  );
}
