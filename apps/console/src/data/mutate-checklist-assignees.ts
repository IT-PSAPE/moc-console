import { moc } from "@/lib/moc-client";
import { notifyChecklistItemAssignment } from "./notify-assignment";
import type { Checklist } from "@moc/types/checklists";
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
  invalidatePersonalAssignments(scope, users);
}

export async function resetChecklistRun(scope: WorkspaceCacheScope, checklistId: string, expectedUpdatedAt: string, activitySessionId: string): Promise<{ checklist: Checklist; userIds: string[] }> {
  if (!isCurrentWorkspaceCacheScope(scope)) throw new Error("Workspace access changed. Please try again.");
  const result = await moc.checklists.resetRun(checklistId, expectedUpdatedAt, scope.workspaceId, activitySessionId);
  invalidatePersonalAssignments(scope, result.userIds);
  return result;
}

function invalidatePersonalAssignments(scope: WorkspaceCacheScope, userIds: string[]): void {
  for (const userId of new Set(userIds)) invalidateWorkspaceScope(scope, assignedChecklistItemsResource(userId));
}
