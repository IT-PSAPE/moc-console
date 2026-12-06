import { moc } from "@/lib/moc-client";
import { MocApiError } from "@moc/sdk/error";
import { getCurrentWorkspaceId } from "./current-workspace";
import { notifyRequestAssignment } from "./notify-assignment";
import { notifyEntityChanged } from "./notify-event";
import type { Request, Status } from "@moc/types/requests";
import { EditableConflictError, editableFieldsMatch } from "@/utils/editable-conflict-error";
import { captureWorkspaceCacheScope } from './workspace-cache-scope';
import { invalidateWorkspaceScope } from './workspace-entity-cache';

export async function updateRequest(request: Request): Promise<Request> {
  const workspaceId = await getCurrentWorkspaceId();
  try {
    return await moc.requests.save(request, workspaceId);
  } catch (error) {
    if (!(error instanceof MocApiError) || error.code !== "stale_request") throw error;
    const latest = await moc.requests.getById(request.id, workspaceId).catch(() => undefined);
    if (!latest) throw error;
    if (editableFieldsMatch(request, latest, ["createdAt", "updatedAt", "categoryName"])) return latest;
    throw new EditableConflictError("This request changed elsewhere. Latest details are loaded and your changes are kept.", latest);
  }
}

export async function archiveRequest(id: string, expectedUpdatedAt: string): Promise<Request> {
  return updateRequestStatus(id, "archived", expectedUpdatedAt);
}

export async function unarchiveRequest(id: string, expectedUpdatedAt: string): Promise<Request> {
  return updateRequestStatus(id, "not_started", expectedUpdatedAt);
}

export async function updateRequestStatus(id: string, status: Status, expectedUpdatedAt?: string): Promise<Request> {
  if (!expectedUpdatedAt) throw new MocApiError("Reload the request before changing its status.", { status: 409, code: "stale_request" });
  const workspaceId = await getCurrentWorkspaceId();
  const saved = await moc.requests.setStatus(id, status, expectedUpdatedAt, workspaceId);
  notifyEntityChanged("request", id);
  return saved;
}

export function deleteRequest(id: string, expectedUpdatedAt: string, workspaceId: string): Promise<void> {
  return moc.requests.delete(id, expectedUpdatedAt, workspaceId);
}

export async function addRequestAssignee(requestId: string, userId: string, duty: string): Promise<void> {
  const workspaceId = await getCurrentWorkspaceId();
  const scope = captureWorkspaceCacheScope(workspaceId);
  const changed = await moc.requests.addAssignee(requestId, userId, duty, workspaceId);
  invalidateWorkspaceScope(scope, `requests:assigned:${userId}`);
  invalidateWorkspaceScope(scope, `request-assignees:${requestId}`);
  invalidateWorkspaceScope(scope, "requests:assignees");
  if (changed) notifyRequestAssignment(requestId, userId, duty);
}

export async function removeRequestAssignee(requestId: string, userId: string): Promise<void> {
  const workspaceId = await getCurrentWorkspaceId();
  const scope = captureWorkspaceCacheScope(workspaceId);
  await moc.requests.removeAssignee(requestId, userId, workspaceId);
  invalidateWorkspaceScope(scope, `requests:assigned:${userId}`);
  invalidateWorkspaceScope(scope, `request-assignees:${requestId}`);
  invalidateWorkspaceScope(scope, "requests:assignees");
}
