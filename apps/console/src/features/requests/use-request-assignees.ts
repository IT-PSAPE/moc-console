import { useCallback, useEffect } from "react";
import { fetchAssigneesByRequestId, type ResolvedAssignee } from "@/data/fetch-assignees";
import { addRequestAssignee, removeRequestAssignee } from "@/data/mutate-requests";
import { useWorkspaceResource } from "@/hooks/use-workspace-resource";
import { useWorkspace } from "@/lib/workspace-context";
import { useFeedback } from "@moc/ui/components/feedback/feedback-provider";
import { getErrorMessage } from "@moc/utils/get-error-message";

const emptyAssignees: ResolvedAssignee[] = [];

type UseRequestAssigneesOptions = { enabled: boolean; isBusy: boolean };

export function useRequestAssignees(requestId: string, { enabled, isBusy }: UseRequestAssigneesOptions) {
  const { currentWorkspaceId, role } = useWorkspace();
  const { toast } = useFeedback();
  const canRead = enabled && Boolean(currentWorkspaceId) && role?.can_read === true;
  // New assignments require create permission. Update permission applies to existing assignments.
  const canAdd = canRead && !isBusy && role?.can_create === true;
  const canRemove = canRead && !isBusy && role?.can_delete === true;
  const fetcher = useCallback((workspaceId: string) => workspaceId ? fetchAssigneesByRequestId(requestId) : Promise.resolve(emptyAssignees), [requestId]);
  const resource = useWorkspaceResource({ emptyValue: emptyAssignees, fetcher, resource: `request-assignees:${requestId}`, workspaceId: currentWorkspaceId, enabled: canRead && Boolean(requestId) });
  const { load: refresh, data: assignees, error, isLoading } = resource;
  const refreshNow = useCallback(() => refresh(true), [refresh]);

  useEffect(() => {
    if (error) toast({ title: "Failed to load members", description: getErrorMessage(error, "The request members could not be loaded."), variant: "error" });
  }, [error, toast]);

  const addMember = useCallback(async (userId: string) => {
    if (!canAdd) return;
    try {
      await addRequestAssignee(requestId, userId, "");
      await refreshNow();
    } catch (error) {
      toast({ title: "Failed to add member", description: getErrorMessage(error, "The request member could not be added."), variant: "error" });
    }
  }, [canAdd, refreshNow, requestId, toast]);

  const removeMember = useCallback(async (userId: string) => {
    if (!canRemove) return;
    try {
      await removeRequestAssignee(requestId, userId);
      await refreshNow();
    } catch (error) {
      toast({ title: "Failed to remove member", description: getErrorMessage(error, "The request member could not be removed."), variant: "error" });
    }
  }, [canRemove, refreshNow, requestId, toast]);

  const label = assignees.length
    ? assignees.map((assignee) => `${assignee.name} ${assignee.surname}`).join(", ")
    : canAdd ? "Assign members…" : "No assignees";

  return {
    state: { assignees, isLoading, label },
    actions: { addMember: canAdd ? addMember : undefined, removeMember: canRemove ? removeMember : undefined },
  };
}
