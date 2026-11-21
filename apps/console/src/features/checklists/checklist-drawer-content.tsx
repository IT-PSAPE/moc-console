import { ItemDiscussionPanel } from "@/features/item-discussion/item-discussion-panel"
import { Files as MultiplePagesPlus, FolderPlus, ArrowsOut as Expand, Plus, PlusSquare, Trash, X as Xmark } from '@phosphor-icons/react';
import { Button } from "@moc/ui/components/controls/button";
import { Divider } from "@moc/ui/components/display/divider";
import { Label, Paragraph } from "@moc/ui/components/display/text";
import { InlineEditableText } from "@moc/ui/components/form/inline-editable-text";
import { ConfirmationDialog } from "@moc/ui/components/overlays/confirmation-dialog";
import { SplitPanel } from "@moc/ui/components/layout/split-panel";
import { Dropdown } from "@moc/ui/components/overlays/dropdown";
import type { Checklist } from "@moc/types/checklists";
import { useChecklistPanel } from "./use-checklist-panel";
import { ChecklistEditorContent } from "./checklist-editor-content";
import { RequestLinkField } from "@/features/request-links/request-link-field";
import { ChecklistSaveError } from "./checklist-save-error";

export function ChecklistPanelContent({ checklist, open, onClose }: { checklist: Checklist; open: boolean; onClose: () => void }) {
  const { state, actions, meta, deleteDialog } = useChecklistPanel(checklist, onClose);

  return (
    <>
      <SplitPanel.Header className="flex items-center gap-1">
        <Button.Icon aria-label="Close checklist" variant="ghost" size="sm" icon={<Xmark weight="regular" />} onClick={actions.close} />
        <Button.Icon aria-label="Open full page" variant="ghost" size="sm" icon={<Expand />} onClick={actions.openFullPage} />
        <div className="flex-1" />
        <Paragraph.sm className="mr-2 text-tertiary">{meta.checked}/{meta.total} done</Paragraph.sm>
        {meta.canCreate && checklist.kind === "instance" && <Button.Icon aria-label="Save as checklist template" variant="ghost" size="sm" icon={<MultiplePagesPlus />} onClick={actions.createTemplate} disabled={state.isCreatingTemplate} />}
        {meta.canDelete && <Button.Icon aria-label="Delete checklist" variant="danger-secondary" size="sm" icon={<Trash />} onClick={actions.openDelete} />}
      </SplitPanel.Header>

      <SplitPanel.Content>
        <div className="flex items-start gap-2">
          <div className="mr-auto min-w-0 flex-1">
            <Label.md className="block whitespace-normal break-words [overflow-wrap:anywhere]">{meta.canEdit ? <InlineEditableText value={checklist.name} onSave={actions.updateName} ariaLabel="Checklist name" wrap className="label-md w-full" /> : checklist.name}</Label.md>
            <Paragraph.sm className="pt-1 text-tertiary whitespace-normal break-words [overflow-wrap:anywhere]">{meta.canEdit ? <InlineEditableText value={checklist.description} onSave={actions.updateDescription} ariaLabel="Checklist description" allowEmpty wrap className="paragraph-sm w-full" placeholder="Add description" /> : checklist.description}</Paragraph.sm>
          </div>
          {meta.canEdit && meta.canCreate && <Dropdown placement="bottom">
            <Dropdown.Trigger><Button.Icon aria-label="Add checklist content" variant="ghost" size="sm" icon={<Plus weight="regular" />} /></Dropdown.Trigger>
            <Dropdown.Panel>
              <Dropdown.Item onSelect={actions.addItem}><PlusSquare className="size-4" />Item</Dropdown.Item>
              <Dropdown.Item onSelect={actions.addSection}><FolderPlus className="size-4" />Section</Dropdown.Item>
            </Dropdown.Panel>
          </Dropdown>}
        </div>

        {checklist.kind === "instance" && <RequestLinkField kind="checklist" id={checklist.id} />}

        <Divider className="my-0" />
        <ChecklistSaveError checklistId={checklist.id} />
        <ChecklistEditorContent checklist={checklist} onUpdate={actions.updateChecklist} addRequest={state.addRequest} onAddRequestDismiss={actions.dismissAdd} />

        <Divider className="my-0" />
        <ItemDiscussionPanel kind="checklist" itemId={checklist.id} enabled={open} />
      </SplitPanel.Content>

      <ConfirmationDialog {...deleteDialog} />
    </>
  );
}
