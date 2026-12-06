import { moc } from "@/lib/moc-client";
import { notifyChecklistItemAssignment } from "./notify-assignment";
import { isCurrentWorkspaceCacheScope, type WorkspaceCacheScope } from "./workspace-cache-scope";
import { invalidateWorkspaceScope } from "./workspace-entity-cache";

export function assignedChecklistItemsResource(userId: string): string {
  return `checklist-assignments:${userId}`;
}

export async function addChecklistItemAssignee(checklistItemId: string, userId: string, scope: WorkspaceCacheScope): Promise<void> {
  try {
    if (!isCurrentWorkspaceCacheScope(scope)) throw new Error("Workspace access changed. Please try again.");
    const created = await moc.checklists.addAssignee(checklistItemId, userId, scope.workspaceId);
    if (created && isCurrentWorkspaceCacheScope(scope)) notifyChecklistItemAssignment(checklistItemId, userId);
  } finally {
    invalidateWorkspaceScope(scope, assignedChecklistItemsResource(userId));
  }
}

export async function removeChecklistItemAssignee(checklistItemId: string, userId: string, scope: WorkspaceCacheScope): Promise<void> {
  try {
    if (!isCurrentWorkspaceCacheScope(scope)) throw new Error("Workspace access changed. Please try again.");
    await moc.checklists.removeAssignee(checklistItemId, userId, scope.workspaceId);
  } finally {
    invalidateWorkspaceScope(scope, assignedChecklistItemsResource(userId));
  }
}
