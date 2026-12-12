import type { ChecklistAssignments } from "@/data/fetch-assignees";
import { applyAssignment, type AssignmentEdit } from "@/features/assignees/use-pending-assignments";

export const rosterKey = "members";

/** Assigning someone also puts them on the team. Clearing a duty keeps them available. */
export function applyChecklistAssignment(current: ChecklistAssignments, entityId: string, edit: AssignmentEdit): ChecklistAssignments {
  if (entityId === rosterKey) return { ...current, members: applyAssignment(current.members, edit) };
  const items = new Map(current.items);
  const assigned = applyAssignment(items.get(entityId) ?? [], edit);
  if (assigned.length) items.set(entityId, assigned);
  else items.delete(entityId);
  return { items, members: edit.kind === "add" ? applyAssignment(current.members, edit) : current.members };
}
