import { moc } from "@/lib/moc-client";
import { getCurrentWorkspaceId } from "./current-workspace";
import { notifyChecklistItemAssignment } from "./notify-assignment";
import { captureWorkspaceCacheScope } from "./workspace-cache-scope";
import { invalidateWorkspaceScope } from "./workspace-entity-cache";

export function assignedChecklistItemsResource(userId: string): string {
  return `checklist-assignments:${userId}`;
}

export async function addChecklistItemAssignee(checklistItemId: string, userId: string): Promise<void> {
  const workspaceId = await getCurrentWorkspaceId();
  const scope = captureWorkspaceCacheScope(workspaceId);
  try {
    const created = await moc.checklists.addAssignee(checklistItemId, userId, workspaceId);
    if (created) notifyChecklistItemAssignment(checklistItemId, userId);
  } finally {
    invalidateWorkspaceScope(scope, assignedChecklistItemsResource(userId));
  }
}

export async function removeChecklistItemAssignee(checklistItemId: string, userId: string): Promise<void> {
  const workspaceId = await getCurrentWorkspaceId();
  const scope = captureWorkspaceCacheScope(workspaceId);
  try {
    await moc.checklists.removeAssignee(checklistItemId, userId, workspaceId);
  } finally {
    invalidateWorkspaceScope(scope, assignedChecklistItemsResource(userId));
  }
}
