import { RequestLinkedRecords } from "@/features/request-links/request-linked-records"
import { Drawer, useDrawer } from "@moc/ui/components/overlays/drawer";
import { Dropdown } from "@moc/ui/components/overlays/dropdown";
import { Divider } from "@moc/ui/components/display/divider";
import { Button } from "@moc/ui/components/controls/button";
import { Label } from "@moc/ui/components/display/text";
import type { Request } from "@moc/types/requests";
import { UnsavedChangesDialog as UnsavedChangesModal } from "@moc/ui/components/overlays/unsaved-changes-dialog"
import { ConfirmationDialog } from "@moc/ui/components/overlays/confirmation-dialog";
import { useRequests } from "./request-provider";
import { Archive, UploadSimple as UploadSquare, DotsThreeVertical as MoreVert, ArrowsOut as Expand, Trash, X as Xmark } from '@phosphor-icons/react';
import { useRef, type RefObject } from "react";
import { RequestAssigneeList } from "./request-assignee-list";
import { RequestFiveW } from "./request-five-w";
import { RequestFlow } from "./request-flow";
import { RequestMetaFields } from "./request-meta-fields";
import { RequestShareActions } from "./request-share-actions";
import { ItemDiscussionPanel } from "@/features/item-discussion/item-discussion-panel";
import { RequestTitle } from "./request-title";
import { useRequestDetail } from "./use-request-detail";
import { useDrawerClose } from "@/hooks/use-drawer-close";
import { useDrawerEditorGuard } from "@/hooks/use-drawer-editor-guard";
import { Alert } from "@moc/ui/components/feedback/alert";
import { EditConflictFeedback } from "@moc/ui/components/feedback/edit-conflict-feedback"
import { SplitPanel } from "@moc/ui/components/layout/split-panel";

export type RequestDrawerProps = {
  request: Request;
  onRequestClose?: () => void;
  isDirtyRef?: RefObject<boolean>;
  requestCloseRef?: RefObject<(() => void) | null>;
};

export function RequestDrawer({ request, onRequestClose, isDirtyRef, requestCloseRef }: RequestDrawerProps) {
  return (
    <Drawer.Portal>
      <Drawer.Backdrop />
      <Drawer.Panel aria-label={request.title} className="max-w-lg">
        <RequestDrawerContent
          request={request}
          onRequestClose={onRequestClose}
          isDirtyRef={isDirtyRef}
          requestCloseRef={requestCloseRef}
        />
      </Drawer.Panel>
    </Drawer.Portal>
  );
}

function RequestDrawerContent({ request, onRequestClose, isDirtyRef, requestCloseRef }: RequestDrawerProps) {
  const { state: drawerState } = useDrawer();
  const closeDrawer = useDrawerClose(onRequestClose);

  return (
    <RequestPanelContent
      request={request}
      open={drawerState.isOpen}
      onClose={closeDrawer}
      isDirtyRef={isDirtyRef}
      requestCloseRef={requestCloseRef}
    />
  );
}

type RequestPanelContentProps = Omit<RequestDrawerProps, "onRequestClose"> & {
  onClose: () => void;
  open: boolean;
};

export function RequestPanelContent({ request, onClose, open, isDirtyRef, requestCloseRef }: RequestPanelContentProps) {
  const shareTargetRef = useRef<HTMLDivElement | null>(null);
  const {
    state: { requestCategories },
    actions: { syncRequest },
  } = useRequests();

  const detail = useRequestDetail({ request, syncRequest, assigneesEnabled: open, onArchiveChanged: onClose, onDeleted: onClose });
  const { store } = detail;

  const saveRef = useRef<HTMLButtonElement>(null)
  const closeRef = useRef<HTMLButtonElement>(null)
  const guard = useDrawerEditorGuard({ close: onClose, discard: detail.actions.discard, href: `/requests/${request.id}`, isDirty: store.state.isDirty, isDirtyRef, requestCloseRef, save: detail.actions.handleSave });

  function handleTitleChange(value: string) {
    store.actions.updateField("title", value);
  }

  return (
    <>
      {/* Toolbar */}
      <RequestShareActions.Root request={store.state.draft} targetRef={shareTargetRef}>
        <SplitPanel.Header className="gap-2">
          <Button.Icon ref={closeRef} aria-label="Close request" variant="ghost" size="sm" icon={<Xmark weight="regular" />} onClick={guard.actions.requestClose} />
          <Button.Icon
            variant="ghost"
            size="sm"
            aria-label="Open full page"
            icon={<Expand />}
            onClick={guard.actions.openFullPage}
          />
          <div className="flex-1" />
          <RequestShareActions.LinkButton size="sm" />
          <RequestShareActions.ScreenshotButton size="sm" />
          <RequestShareActions.CopyButton size="sm" />
          {(detail.meta.canEdit || detail.meta.canDelete) && <Dropdown placement="bottom">
            <Dropdown.Trigger>
              <Button.Icon aria-label="More request actions" variant="secondary" size="sm" icon={<MoreVert weight="regular" />} />
            </Dropdown.Trigger>
            <Dropdown.Panel>
              <Dropdown.Item disabled={!detail.meta.canEdit || store.state.isDirty} onSelect={detail.actions.handleArchiveToggle}>
                {request.status === "archived" ? (
                  <>
                    <UploadSquare className="size-4" />
                    Unarchive
                  </>
                ) : (
                  <>
                    <Archive className="size-4" />
                    Archive
                  </>
                )}
              </Dropdown.Item>
              <Dropdown.Separator />
              <Dropdown.Item disabled={!detail.meta.canDelete} onSelect={detail.actions.openDeleteModal}>
                <Trash className="size-4 text-error" />
                <span className="text-error">Delete</span>
              </Dropdown.Item>
            </Dropdown.Panel>
          </Dropdown>}
        </SplitPanel.Header>

        <SplitPanel.Content>
          <div ref={shareTargetRef} className="flex flex-col gap-4">
            <Label.md><RequestTitle value={store.state.draft.title} onChange={handleTitleChange} disabled={!detail.meta.canEdit} className="w-full whitespace-normal break-words [overflow-wrap:anywhere]" /></Label.md>

            <EditConflictFeedback {...detail.conflictFeedback} focusOnResolved={store.state.isDirty ? saveRef : closeRef} />
            <RequestMetaFields
              request={store.state.draft}
              categories={requestCategories}
              editable={detail.meta.canEdit}
              dueDate={detail.dueDate}
              onFieldChange={store.actions.updateField}
            >
              <RequestAssigneeList {...detail.assigneeList} />
              <RequestLinkedRecords request={request} enabled={open} />
            </RequestMetaFields>

            <Divider className="my-0" />
            <RequestFiveW request={store.state.draft} />

            {store.state.draft.flow && (
              <>
                <Divider className="my-0" />
                <RequestFlow request={store.state.draft} />
              </>
            )}

            <Divider className="my-0" />
            <ItemDiscussionPanel kind="request" itemId={request.id} enabled={open} />
          </div>
        </SplitPanel.Content>
      </RequestShareActions.Root>

      {/* Save footer — visible only when dirty */}
      {store.state.isDirty && (
        <SplitPanel.Footer feedback={detail.saveError && <Alert {...detail.saveError} variant="error" />}>
          <Button variant="secondary" onClick={detail.actions.discard} disabled={store.state.isSaving}>
            Discard
          </Button>
          {detail.meta.canUpdate && <Button ref={saveRef} onClick={detail.actions.handleSave} disabled={store.state.isSaving || store.state.hasConflicts || !detail.meta.canEdit}>
            {store.state.isSaving ? "Saving…" : "Save"}
          </Button>}
        </SplitPanel.Footer>
      )}

      {/* Unsaved changes modal */}
      <UnsavedChangesModal
        open={guard.state.isPromptOpen}
        onSave={detail.meta.canUpdate && !store.state.hasConflicts ? guard.actions.saveAndClose : undefined}
        message={store.state.hasConflicts ? "Return to the editor to resolve conflicting edits before saving." : undefined}
        onDiscard={guard.actions.discardAndClose}
        onCancel={guard.actions.cancel}
        isSaving={store.state.isSaving}
        error={detail.saveError}
      />

      {/* Delete confirmation modal */}
      <ConfirmationDialog {...detail.deleteDialog} />
    </>
  );
}
