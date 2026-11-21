import { ItemDiscussionPanel } from "@/features/item-discussion/item-discussion-panel"
import { Drawer, useDrawer } from "@moc/ui/components/overlays/drawer";
import { Divider } from "@moc/ui/components/display/divider";
import { Button } from "@moc/ui/components/controls/button";
import { Label, Paragraph } from "@moc/ui/components/display/text";
import { UnsavedChangesDialog as UnsavedChangesModal } from "@moc/ui/components/overlays/unsaved-changes-dialog"
import { ConfirmationDialog } from "@moc/ui/components/overlays/confirmation-dialog";
import { EquipmentBookingsSection } from "./equipment-bookings-section";
import { EquipmentPropertiesSection } from "./equipment-properties-section";
import { EquipmentThumbnail } from "./equipment-thumbnail";
import { useEquipmentEditor } from "./use-equipment-editor";
import type { Equipment } from "@moc/types/equipment";
import { ArrowsOut as Expand, Trash, X as Xmark } from '@moc/ui/icons';
import { useRef, type RefObject } from "react";
import { useDrawerClose } from "@/hooks/use-drawer-close";
import { useDrawerEditorGuard } from "@/hooks/use-drawer-editor-guard";
import { Alert } from "@moc/ui/components/feedback/alert";
import { EditConflictFeedback } from "@moc/ui/components/feedback/edit-conflict-feedback";
import { SplitPanel } from "@moc/ui/components/layout/split-panel";
import { Header } from "@moc/ui/components/display/header";

export type EquipmentDrawerProps = {
  equipment: Equipment;
  onEquipmentClose?: () => void;
  isDirtyRef?: RefObject<boolean>;
  requestCloseRef?: RefObject<(() => void) | null>;
};

export function EquipmentDrawer({ equipment, onEquipmentClose, isDirtyRef, requestCloseRef }: EquipmentDrawerProps) {
  return (
    <Drawer.Portal>
      <Drawer.Backdrop />
      <Drawer.Panel aria-label="Equipment details" className="max-w-lg">
        <EquipmentDrawerContent
          equipment={equipment}
          onEquipmentClose={onEquipmentClose}
          isDirtyRef={isDirtyRef}
          requestCloseRef={requestCloseRef}
        />
      </Drawer.Panel>
    </Drawer.Portal>
  );
}

function EquipmentDrawerContent({ equipment, onEquipmentClose, isDirtyRef, requestCloseRef }: EquipmentDrawerProps) {
  const { state: drawerState } = useDrawer();
  const closeDrawer = useDrawerClose(onEquipmentClose);

  return <EquipmentPanelContent equipment={equipment} open={drawerState.isOpen} onClose={closeDrawer} isDirtyRef={isDirtyRef} requestCloseRef={requestCloseRef} />;
}

type EquipmentPanelContentProps = Omit<EquipmentDrawerProps, "onEquipmentClose"> & {
  onClose: () => void;
  open: boolean;
};

export function EquipmentPanelContent({ equipment, onClose, open, isDirtyRef, requestCloseRef }: EquipmentPanelContentProps) {

  const editor = useEquipmentEditor(equipment, onClose);
  const { store } = editor;

  const saveRef = useRef<HTMLButtonElement>(null)
  const closeRef = useRef<HTMLButtonElement>(null)
  const guard = useDrawerEditorGuard({ close: onClose, discard: editor.actions.discard, href: `/equipment/${equipment.id}`, isDirty: store.state.isDirty, isDirtyRef, requestCloseRef, save: editor.actions.save });

  const draft = store.state.draft;

  return (
    <>
      {/* Header */}
      <SplitPanel.Header className="flex items-center gap-1">
        <Button.Icon ref={closeRef} aria-label="Close equipment" variant="ghost" size="sm" icon={<Xmark />} onClick={guard.actions.requestClose} />
        <Button.Icon
          variant="ghost"
          size="sm"
          aria-label="Open full page"
          icon={<Expand />}
          onClick={guard.actions.openFullPage}
        />
        <div className="flex-1" />
        {editor.meta.canDelete && <Button.Icon
          variant="danger-secondary"
          size="sm"
          aria-label="Delete equipment"
          icon={<Trash />}
          onClick={editor.actions.openDelete}
        />}
      </SplitPanel.Header>

      <SplitPanel.Content>
        {/* Thumbnail + Name */}
        <Header className="gap-3">
          <EquipmentThumbnail equipment={draft} size="lg" />
          <Header.Lead className="[overflow-wrap:anywhere]">
            <Label.md>{draft.name}</Label.md>
            <Paragraph.sm className="text-tertiary">
              {draft.serialNumber}
            </Paragraph.sm>
          </Header.Lead>
        </Header>

        <EditConflictFeedback {...editor.state.conflictFeedback} focusOnResolved={store.state.isDirty ? saveRef : closeRef} />

        <EquipmentPropertiesSection
          draft={draft}
          onUpdateField={store.actions.updateField} disabled={!editor.meta.canEdit}
        />

        <Divider className="my-0" />
        <EquipmentBookingsSection equipmentId={equipment.id} />

        <Divider className="my-0" />
        <ItemDiscussionPanel kind="equipment" itemId={equipment.id} enabled={open} />
      </SplitPanel.Content>

      {/* Save footer — visible only when dirty */}
      {store.state.isDirty && (
        <SplitPanel.Footer feedback={editor.state.saveError && <Alert {...editor.state.saveError} variant="error" />}>
          <Button variant="secondary" onClick={editor.actions.discard} disabled={store.state.isSaving}>
            Discard
          </Button>
          <Button ref={saveRef} onClick={editor.actions.save} disabled={store.state.isSaving || store.state.hasConflicts || !editor.meta.canEdit}>
            {store.state.isSaving ? "Saving…" : "Save"}
          </Button>
        </SplitPanel.Footer>
      )}

      {/* Unsaved changes modal */}
      <UnsavedChangesModal
        open={guard.state.isPromptOpen}
        onSave={editor.meta.canUpdate && !store.state.hasConflicts ? guard.actions.saveAndClose : undefined}
        message={store.state.hasConflicts ? "Return to the editor to resolve conflicting edits before saving." : undefined}
        onDiscard={guard.actions.discardAndClose}
        onCancel={guard.actions.cancel}
        isSaving={store.state.isSaving}
        error={editor.state.saveError}
      />

      {/* Delete confirmation modal */}
      <ConfirmationDialog {...editor.deleteDialog} />
    </>
  );
}
