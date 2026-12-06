import { moc } from "@/lib/moc-client";
import { MocApiError } from "@moc/sdk/error";
import { getCurrentWorkspaceId } from "./current-workspace";
import { notifyEntityChanged } from "./notify-event";
import type { Request, Status } from "@moc/types/requests";
import { EditableConflictError, editableFieldsMatch } from "@/utils/editable-conflict-error";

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
