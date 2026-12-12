import { ChecklistAssignees } from "@/features/checklists/checklist-assignees"
import { ChecklistAddMenu } from "./checklist-add-menu";
import { ItemDiscussionPanel } from "@/features/item-discussion/item-discussion-panel"
import { Files as MultiplePagesPlus, ArrowsOut as Expand, Trash, X as Xmark } from '@moc/ui/icons';
import { Button } from "@moc/ui/components/controls/button";
import { Divider } from "@moc/ui/components/display/divider";
import { Label, Paragraph } from "@moc/ui/components/display/text";
import { InlineEditableText } from "@moc/ui/components/form/inline-editable-text";
import { ConfirmationDialog } from "@moc/ui/components/overlays/confirmation-dialog";
import { SplitPanel } from "@moc/ui/components/layout/split-panel";
import type { Checklist } from "@moc/types/checklists";
import { useChecklistPanel } from "./use-checklist-panel";
import { ChecklistEditorContent } from "./checklist-editor-content";

export function ChecklistPanelContent({ checklist, open, onClose }: { checklist: Checklist; open: boolean; onClose: () => void }) {
  const { state, actions, meta, deleteDialog } = useChecklistPanel(checklist, onClose);

  return (
    <ChecklistAssignees.Root key={meta.activitySessionId} checklistId={checklist.kind === "instance" ? checklist.id : ""} activitySessionId={meta.activitySessionId}>
      <SplitPanel.Header className="flex items-center gap-1">
        <Button.Icon aria-label="Close checklist" variant="ghost" size="sm" icon={<Xmark />} onClick={actions.close} />
        <Button.Icon aria-label="Open full page" variant="ghost" size="sm" icon={<Expand />} onClick={actions.openFullPage} />
        <div className="flex-1" />
        <Paragraph.sm className="mr-2 text-tertiary">{meta.counts.checked}/{meta.counts.total} done</Paragraph.sm>
        {checklist.kind === "instance" && <ChecklistAssignees.Reset checked={meta.counts.checked} onUpdate={actions.update} />}
        {meta.canCreate && checklist.kind === "instance" && <Button.Icon aria-label="Save as checklist template" variant="ghost" size="sm" icon={<MultiplePagesPlus />} onClick={actions.createTemplate} disabled={state.isCreatingTemplate} />}
        {meta.canDelete && <Button.Icon aria-label="Delete checklist" variant="danger-secondary" size="sm" icon={<Trash />} onClick={actions.openDelete} />}
      </SplitPanel.Header>

      <SplitPanel.Content>
        <div className="flex items-start gap-2">
          <div className="mr-auto min-w-0 flex-1">
            <Label.md className="block whitespace-normal break-words [overflow-wrap:anywhere]">{meta.canEdit ? <InlineEditableText value={checklist.name} onSave={actions.updateName} ariaLabel="Checklist name" wrap className="label-md w-full" /> : checklist.name}</Label.md>
            <Paragraph.sm className="pt-1 text-tertiary whitespace-normal break-words [overflow-wrap:anywhere]">{meta.canEdit ? <InlineEditableText value={checklist.description} onSave={actions.updateDescription} ariaLabel="Checklist description" allowEmpty wrap className="paragraph-sm w-full" placeholder="Add description" /> : checklist.description}</Paragraph.sm>
          </div>
          {meta.canEdit && meta.canCreate && <ChecklistAddMenu onAddItem={actions.addItem} onAddSection={actions.addSection} />}
        </div>

        <ChecklistEditorContent checklist={checklist} onUpdate={actions.update} addRequest={state.addRequest} onAddRequestDismiss={actions.dismissAdd} />

        <Divider className="my-0" />
        <ItemDiscussionPanel kind="checklist" itemId={checklist.id} enabled={open} />
      </SplitPanel.Content>

      <ConfirmationDialog {...deleteDialog} />
    </ChecklistAssignees.Root>
  );
}
