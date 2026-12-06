import { moc } from "@/lib/moc-client";
import { notifyRequestAssignment } from "./notify-assignment";
import type { ResolvedAssignee } from "./fetch-assignees";
import { fetchAssigneesByRequestId, requestAssigneeIndexResource, requestAssigneesResource, type RequestAssigneeIndex } from "./fetch-request-assignees";
import { isCurrentWorkspaceCacheScope, type WorkspaceCacheScope } from "./workspace-cache-scope";
import { invalidateWorkspaceScope } from "./workspace-entity-cache";
import { getWorkspaceResourceState, setWorkspaceResourceData, updateWorkspaceResourceData } from "./workspace-resource-cache";
import { queueWorkspaceMutation } from "./workspace-mutation-queue";

type AssignmentChange = { kind: "add"; duty: string } | { kind: "remove" };

function publishRequestAssignees(workspaceId: string, requestId: string, assignees: ResolvedAssignee[]): void {
  setWorkspaceResourceData(workspaceId, requestAssigneesResource(requestId), assignees);
  updateWorkspaceResourceData<RequestAssigneeIndex>(workspaceId, requestAssigneeIndexResource, (current) => {
    if (!current) return undefined;
    const next = { ...current };
    if (assignees.length > 0) {
      next[requestId] = assignees.map(({ id, name, surname, avatarUrl }) => ({ id, name, surname, avatarUrl }));
    } else {
      delete next[requestId];
    }
    return next;
  });
}

export function changeRequestAssignee(scope: WorkspaceCacheScope, requestId: string, userId: string, change: AssignmentChange, canProceed: () => boolean = () => true): Promise<{ changed: boolean; member: ResolvedAssignee | undefined }> {
  const { workspaceId } = scope;
  const detailResource = requestAssigneesResource(requestId);

  return queueWorkspaceMutation(scope, detailResource, async () => {
    if (!canProceed()) throw new Error("Workspace access changed. Please try again.");
    const previous = getWorkspaceResourceState<ResolvedAssignee[]>(workspaceId, detailResource).data?.find((member) => member.id === userId);
    const adding = change.kind === "add";
    let changed: boolean;
    let assignees: ResolvedAssignee[];

    try {
      if (adding) {
        changed = await moc.requests.addAssignee(requestId, userId, change.duty, workspaceId);
      } else {
        await moc.requests.removeAssignee(requestId, userId, workspaceId);
        changed = Boolean(previous);
      }

      if (!isCurrentWorkspaceCacheScope(scope) || !canProceed()) throw new Error("Workspace access changed. Please try again.");
      if (adding && changed) notifyRequestAssignment(requestId, userId, change.duty);
      assignees = await fetchAssigneesByRequestId(requestId, workspaceId).catch((error: unknown) => {
        throw new Error("The change could not be verified. Check the refreshed assignees before trying again.", { cause: error });
      });
      if (!isCurrentWorkspaceCacheScope(scope)) throw new Error("Workspace access changed. Please try again.");
    } catch (error) {
      invalidateWorkspaceScope(scope, detailResource);
      invalidateWorkspaceScope(scope, requestAssigneeIndexResource);
      throw error;
    }

    // Confirm against a fresh read and update every display for this request together.
    publishRequestAssignees(workspaceId, requestId, assignees);
    if (!getWorkspaceResourceState(workspaceId, requestAssigneeIndexResource).isLoaded) {
      invalidateWorkspaceScope(scope, requestAssigneeIndexResource);
    }
    const member = assignees.find((assignee) => assignee.id === userId);
    if (Boolean(member) !== adding) {
      throw new Error(adding ? "The member did not appear in the confirmed assignee list. Choose another member or try again." : "This member is still assigned. Try again.");
    }
    return { changed, member: adding ? member : previous };
  });
}
