import type { Checklist } from "@moc/types/checklists";
import { ChecklistAssignees } from "./checklist-assignees";
import { ChecklistContent } from "./checklist-content";
import type { ChecklistAddRequest, ChecklistUpdate } from "./checklist-types";
import { useChecklistPermissions } from "./use-checklist-permissions";
import { ChecklistReadOnlyContent } from "./checklist-read-only-content";

type ChecklistEditorContentProps = {
  checklist: Checklist;
  onUpdate: (update: ChecklistUpdate) => void;
  addRequest: ChecklistAddRequest;
  onAddRequestDismiss: () => void;
};

export function ChecklistEditorContent({ checklist, onUpdate, addRequest, onAddRequestDismiss }: ChecklistEditorContentProps) {
  const { canEdit } = useChecklistPermissions();
  if (!canEdit) {
    return checklist.kind === "template" ? <ChecklistReadOnlyContent checklist={checklist} /> : (
      <ChecklistAssignees.Root checklistId={checklist.id}>
        <ChecklistReadOnlyContent checklist={checklist} itemSlot={ChecklistAssignees.Item} />
      </ChecklistAssignees.Root>
    );
  }
  if (checklist.kind === "template") {
    return <ChecklistContent checklist={checklist} onUpdate={onUpdate} addRequest={addRequest} onAddRequestDismiss={onAddRequestDismiss} />;
  }

  return (
    <ChecklistAssignees.Root checklistId={checklist.id}>
      <ChecklistContent checklist={checklist} onUpdate={onUpdate} addRequest={addRequest} onAddRequestDismiss={onAddRequestDismiss} itemSlot={ChecklistAssignees.Item} />
    </ChecklistAssignees.Root>
  );
}
