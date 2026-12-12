import { moc } from "@/lib/moc-client";
import { notifyChecklistItemAssignment } from "./notify-assignment";
import { isCurrentWorkspaceCacheScope, type WorkspaceCacheScope } from "./workspace-cache-scope";
import { invalidateWorkspaceScope } from "./workspace-entity-cache";

export function assignedChecklistItemsResource(userId: string): string {
  return `checklist-assignments:${userId}`;
}

export async function changeChecklistAssignment(scope: WorkspaceCacheScope, checklistId: string, itemId: string | null, userId: string, action: "add" | "remove", activitySessionId: string): Promise<void> {
  if (!isCurrentWorkspaceCacheScope(scope)) throw new Error("Workspace access changed. Please try again.");
  const { workspaceId } = scope;
  if (itemId === null) {
    const mutate = action === "add" ? moc.checklists.addMember : moc.checklists.removeMember;
    return mutate(checklistId, userId, workspaceId, activitySessionId);
  }
  try {
    if (action === "add") {
      const created = await moc.checklists.addAssignee(itemId, userId, workspaceId, activitySessionId);
      if (created && isCurrentWorkspaceCacheScope(scope)) notifyChecklistItemAssignment(itemId, userId);
    } else {
      await moc.checklists.removeAssignee(itemId, userId, workspaceId, activitySessionId);
    }
  } finally {
    invalidateWorkspaceScope(scope, assignedChecklistItemsResource(userId));
  }
}

export async function clearChecklistAssignments(scope: WorkspaceCacheScope, checklistId: string, activitySessionId: string): Promise<void> {
  if (!isCurrentWorkspaceCacheScope(scope)) throw new Error("Workspace access changed. Please try again.");
  const users = await moc.checklists.clearAssignments(checklistId, scope.workspaceId, activitySessionId);
  for (const userId of users) invalidateWorkspaceScope(scope, assignedChecklistItemsResource(userId));
}
