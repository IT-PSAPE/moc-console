import { useCallback, useEffect } from "react";
import { fetchAssigneesByRequestId, type ResolvedAssignee } from "@/data/fetch-assignees";
import { addRequestAssignee, removeRequestAssignee } from "@/data/mutate-requests";
import { getWorkspaceResourceState } from "@/data/workspace-resource-cache";
import { useUndoNotification } from "@/hooks/use-undo-notification";
import { useWorkspaceResource } from "@/hooks/use-workspace-resource";
import { useWorkspace } from "@/lib/workspace-context";
import { useFeedback } from "@moc/ui/components/feedback/feedback-provider";
import { getErrorMessage } from "@moc/utils/get-error-message";

const emptyAssignees: ResolvedAssignee[] = [];

type UseRequestAssigneesOptions = { enabled: boolean; isBusy: boolean };

export function useRequestAssignees(requestId: string, { enabled, isBusy }: UseRequestAssigneesOptions) {
  const { currentWorkspaceId, role } = useWorkspace();
  const { toast } = useFeedback();
  const notifyUndo = useUndoNotification();
  const canRead = enabled && Boolean(currentWorkspaceId) && role?.can_read === true;
  // New assignments require create permission. Update permission applies to existing assignments.
  const canAdd = canRead && !isBusy && role?.can_create === true;
  const canRemove = canRead && !isBusy && role?.can_delete === true;
  const fetcher = useCallback((workspaceId: string) => workspaceId ? fetchAssigneesByRequestId(requestId) : Promise.resolve(emptyAssignees), [requestId]);
  const resourceName = `request-assignees:${requestId}`;
  const resource = useWorkspaceResource({ emptyValue: emptyAssignees, fetcher, resource: resourceName, workspaceId: currentWorkspaceId, enabled: canRead && Boolean(requestId) });
  const { load: refresh, data: assignees, error, isLoading } = resource;
  const refreshNow = useCallback(() => refresh(true), [refresh]);

  useEffect(() => {
    if (error) toast({ title: "Couldn't load members", description: getErrorMessage(error, "The request members could not be loaded."), variant: "error" });
  }, [error, toast]);

  /** Re-adds or removes a member without further prompts; a failure is reported and the list reloaded. */
  const reverse = useCallback(async (action: () => Promise<void>): Promise<void> => {
    try {
      await action();
    } catch (error) {
      toast({ title: "Couldn't undo", description: getErrorMessage(error, "The request member could not be restored."), variant: "error" });
    }
    await refreshNow();
  }, [refreshNow, toast]);

  const addMember = useCallback(async (userId: string) => {
    if (!canAdd) return;
    try {
      await addRequestAssignee(requestId, userId, "");
      await refreshNow();
    } catch (error) {
      toast({ title: "Failed to add member", description: getErrorMessage(error, "The request member could not be added."), variant: "error" });
      return;
    }
    const added = getWorkspaceResourceState<ResolvedAssignee[]>(currentWorkspaceId, resourceName).data?.find((assignee) => assignee.id === userId);
    const title = added ? `Assigned ${added.name}` : "Member assigned";
    if (role?.can_delete !== true) {
      toast({ title, variant: "success" });
      return;
    }
    notifyUndo(title, function undoAdd() { void reverse(() => removeRequestAssignee(requestId, userId)); });
  }, [canAdd, currentWorkspaceId, notifyUndo, refreshNow, requestId, resourceName, reverse, role?.can_delete, toast]);

  const removeMember = useCallback(async (userId: string) => {
    if (!canRemove) return;
    const removed = assignees.find((assignee) => assignee.id === userId);
    try {
      await removeRequestAssignee(requestId, userId);
      await refreshNow();
    } catch (error) {
      toast({ title: "Failed to remove member", description: getErrorMessage(error, "The request member could not be removed."), variant: "error" });
      return;
    }
    const title = removed ? `Removed ${removed.name}` : "Member removed";
    if (role?.can_create !== true) {
      toast({ title, variant: "success" });
      return;
    }
    notifyUndo(title, function undoRemove() { void reverse(() => addRequestAssignee(requestId, userId, removed?.duty ?? "")); });
  }, [assignees, canRemove, notifyUndo, refreshNow, requestId, reverse, role?.can_create, toast]);

  const label = assignees.length
    ? assignees.map((assignee) => `${assignee.name} ${assignee.surname}`).join(", ")
    : canAdd ? "Assign members…" : "No assignees";

  return {
    state: { assignees, isLoading, label },
    actions: { addMember: canAdd ? addMember : undefined, removeMember: canRemove ? removeMember : undefined },
  };
}
