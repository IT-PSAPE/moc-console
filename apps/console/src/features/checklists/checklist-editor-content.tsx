import type { Checklist } from "@moc/types/checklists";
import { Divider } from "@moc/ui/components/display/divider";
import { Label } from "@moc/ui/components/display/text";
import { RequestLinkField } from "@/features/request-links/request-link-field";
import { ChecklistAssignees } from "./checklist-assignees";
import { ChecklistContent } from "./checklist-content";
import { ChecklistSaveError } from "./checklist-save-error";
import type { ChecklistAddRequest, ChecklistUpdate } from "./checklist-types";
import { useChecklistPermissions } from "./use-checklist-permissions";
import { ChecklistReadOnlyContent } from "./checklist-read-only-content";

type ChecklistEditorContentProps = {
  checklist: Checklist;
  checked: number;
  activitySessionId: string;
  onUpdate: (update: ChecklistUpdate) => void;
  addRequest: ChecklistAddRequest;
  onAddRequestDismiss: () => void;
};

export function ChecklistEditorContent({ checklist, checked, activitySessionId, onUpdate, addRequest, onAddRequestDismiss }: ChecklistEditorContentProps) {
  const { canEdit } = useChecklistPermissions();
  const itemSlot = checklist.kind === "instance" ? ChecklistAssignees.Item : undefined;
  const content = (
    <>
      <ChecklistSaveError checklistId={checklist.id} />
      <div className="flex items-center justify-between gap-2">
        <Label.sm className="text-primary">Items</Label.sm>
        {checklist.kind === "instance" && <ChecklistAssignees.Reset checked={checked} onUpdate={onUpdate} />}
      </div>
      {canEdit
        ? <ChecklistContent checklist={checklist} onUpdate={onUpdate} addRequest={addRequest} onAddRequestDismiss={onAddRequestDismiss} itemSlot={itemSlot} />
        : <ChecklistReadOnlyContent checklist={checklist} itemSlot={itemSlot} />}
    </>
  );

  if (checklist.kind === "template") return <div className="flex flex-col gap-3">{content}</div>;
  return (
    <ChecklistAssignees.Root key={activitySessionId} checklistId={checklist.id} activitySessionId={activitySessionId}>
      <div className="flex flex-col gap-1">
        <RequestLinkField kind="checklist" id={checklist.id} />
        <ChecklistAssignees.Members />
      </div>
      <Divider className="my-0" />
      {content}
    </ChecklistAssignees.Root>
  );
}
