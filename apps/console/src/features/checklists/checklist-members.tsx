import { Alert } from "@moc/ui/components/feedback/alert";
import { Button } from "@moc/ui/components/controls/button";
import { AssigneeField } from "@/features/assignees/assignee-field";
import { useChecklistAssigneesContext } from "./checklist-assignees-provider";

export function ChecklistMembers() {
  const { state, actions } = useChecklistAssigneesContext();
  if (state.error) return (
    <Alert title="Couldn't load checklist assignees" description={state.error} variant="error" action={
      <Button variant="secondary" size="sm" onClick={actions.retry} disabled={state.isFetching} aria-busy={state.isFetching || undefined}>
        {state.isFetching ? "Retrying…" : "Retry"}
      </Button>
    } />
  );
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
