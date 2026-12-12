import { AssigneeField } from "@/features/assignees/assignee-field";
import { useChecklistAssigneesContext } from "./checklist-assignees-provider";

export function ChecklistMembers() {
  const { state, actions } = useChecklistAssigneesContext();
  if (state.error) return null;
  return (
    <AssigneeField
      fieldLabel="Members"
      triggerLabel="Manage checklist members"
      assignedLabel="Checklist members"
      label={state.memberLabel}
      assignees={state.members}
      pendingIds={state.memberPendingIds}
      isPending={state.isClearing}
      isLoading={state.isLoading}
      onAddMember={actions.addMember}
      onRemoveMember={actions.removeMember}
    />
  );
}
