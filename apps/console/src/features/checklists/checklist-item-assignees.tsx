import { UserPlus } from '@moc/ui/icons';
import { AssigneeAvatars } from "@/features/assignees/assignee-avatars";
import { AssigneePreview } from "@/features/assignees/assignee-preview";
import { MemberPicker } from "@/features/assignees/member-picker";
import { Button } from "@moc/ui/components/controls/button";
import { Skeleton } from "@moc/ui/components/feedback/skeleton";
import type { ResolvedAssignee } from "@/data/fetch-assignees";
import type { ChecklistItem } from "@moc/types/checklists";
import { useChecklistAssigneesContext } from "./checklist-assignees-provider";
import { useChecklistPermissions } from "./use-checklist-permissions";

export function ChecklistItemAssignees({ item }: { item: ChecklistItem }) {
  const { state, actions } = useChecklistAssigneesContext();
  const assignees = state.assigneesMap.get(item.id) ?? [];
  const { canCreate, canDelete } = useChecklistPermissions();

  function add(member: ResolvedAssignee): void { void actions.add(item.id, member); }
  function remove(userId: string): void { void actions.remove(item.id, userId); }
  if (!canCreate && !canDelete) return <AssigneePreview assignees={assignees} />;

  return (
    <MemberPicker assignees={assignees} preferred={{ label: "Checklist members", members: state.members }} isPending={state.isClearing} pendingIds={state.pendingIds.get(item.id)} onAdd={canCreate ? add : undefined} onRemove={canDelete ? remove : undefined}>
      <Button.Unstyled aria-label="Assign members" disabled={state.isLoading || state.isClearing || Boolean(state.error)} className="flex h-control-sm min-w-0 shrink-0 items-center justify-center gap-1 rounded-lg px-1 text-quaternary transition-colors hover:bg-secondary hover:text-secondary disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:bg-transparent disabled:hover:text-quaternary landscape:h-control-lg">
        {state.isLoading ? <Skeleton className="size-4 rounded-full" /> : assignees.length > 0 ? <AssigneeAvatars assignees={assignees} max={2} /> : <UserPlus className="size-4" />}
      </Button.Unstyled>
    </MemberPicker>
  );
}
