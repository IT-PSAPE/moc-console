import { useCallback, useEffect, useRef } from "react";
import { getCurrentWorkspaceGeneration } from "@/data/current-workspace";
import type { ResolvedAssignee } from "@/data/fetch-assignees";
import { fetchAssigneesByRequestId, requestAssigneesResource } from "@/data/fetch-request-assignees";
import { changeRequestAssignee } from "@/data/mutate-request-assignees";
import { formatAssigneeCount } from "@/features/assignees/format-assignee-count";
import { useExclusiveTask } from "@/hooks/use-exclusive-task";
import { dismissUndoFor, useUndoNotification } from "@/hooks/use-undo-notification";
import { useWorkspaceResource } from "@/hooks/use-workspace-resource";
import { useWorkspace } from "@/lib/workspace-context";
import { useFeedback } from "@moc/ui/components/feedback/feedback-provider";
import { getErrorMessage } from "@moc/utils/get-error-message";

const emptyAssignees: ResolvedAssignee[] = [];
type UseRequestAssigneesOptions = { enabled: boolean; isBusy: boolean };
type AssignmentChange = Parameters<typeof changeRequestAssignee>[3];

export function useRequestAssignees(requestId: string, { enabled, isBusy }: UseRequestAssigneesOptions) {
  const { currentWorkspaceId, role } = useWorkspace();
  const { toast, dismissToast } = useFeedback();
  const failureToastIds = useRef(new Map<string, string>());
  const notifyUndo = useUndoNotification();
  const canRead = enabled && role?.can_read === true;
  const canAdd = canRead && role?.can_create === true;
  const canRemove = canRead && role?.can_delete === true;
  const fetcher = useCallback((workspaceId: string) => fetchAssigneesByRequestId(requestId, workspaceId), [requestId]);
  const resourceName = requestAssigneesResource(requestId);
  const resource = useWorkspaceResource({ emptyValue: emptyAssignees, fetcher, resource: resourceName, workspaceId: currentWorkspaceId, enabled: canRead && Boolean(requestId) });
  const { cacheScope, load, data: assignees, error, isLoading, isFetching } = resource;
  const operation = useExclusiveTask(`${currentWorkspaceId ?? ""}:${resourceName}`);
  const isPending = operation.state.isPending || isBusy;
  const generation = getCurrentWorkspaceGeneration();

  useEffect(() => () => {
    for (const id of failureToastIds.current.values()) dismissToast(id);
    failureToastIds.current.clear();
  }, [dismissToast]);

  function retry(): void {
    void load(true);
  }

  async function change(userId: string, next: AssignmentChange, retrying = false): Promise<void> {
    if (!cacheScope || isPending) return;
    const adding = next.kind === "add";
    const noticeKey = `${cacheScope.workspaceId}:${resourceName}:${userId}`;
    const failureKey = `request-assignee:${noticeKey}:${adding ? "add" : "remove"}`;
    await operation.actions.run(async (signal) => {
      try {
        const { changed, member } = await changeRequestAssignee(cacheScope, requestId, userId, next);
        if (signal.aborted || generation !== getCurrentWorkspaceGeneration()) return;
        dismissFailure(failureKey);
        dismissUndoFor(noticeKey);
        if (!changed || !member) return;
        const title = `${adding ? "Assigned" : "Removed"} ${member.name}`;
        if (adding ? canRemove : canAdd) {
          const reverse: AssignmentChange = adding ? { kind: "remove" } : { kind: "add", duty: member.duty ?? "" };
          notifyUndo(title, function undoChange() { void undo(reverse); }, undefined, noticeKey);
        } else {
          toast({ title, variant: "success" });
        }
      } catch (failure) {
        if (signal.aborted || generation !== getCurrentWorkspaceGeneration()) return;
        if (retrying) throw failure;
        const id = toast({
          title: adding ? "Couldn't assign member" : "Couldn't remove member",
          description: getErrorMessage(failure, "Try again."),
          variant: "error",
          dedupeKey: failureKey,
          retry: () => change(userId, next, true),
        });
        failureToastIds.current.set(failureKey, id);
      }
    });

    function dismissFailure(key: string): void {
      const id = failureToastIds.current.get(key);
      if (!id) return;
      dismissToast(id);
      failureToastIds.current.delete(key);
    }

    async function undo(reverse: AssignmentChange): Promise<void> {
      if (!cacheScope || generation !== getCurrentWorkspaceGeneration()) return;
      try {
        await changeRequestAssignee(cacheScope, requestId, userId, reverse);
      } catch (failure) {
        if (generation === getCurrentWorkspaceGeneration()) {
          toast({ title: "Couldn't undo assignment change", description: getErrorMessage(failure, "Try again."), variant: "error" });
        }
      }
    }
  }

  function addMember(userId: string): void {
    if (canAdd) void change(userId, { kind: "add", duty: "" });
  }

  function removeMember(userId: string): void {
    if (canRemove) void change(userId, { kind: "remove" });
  }

  const label = assignees.length ? formatAssigneeCount(assignees.length) : canAdd ? "Assign members…" : "No assignees";

  return {
    state: { assignees, error, isFetching, isLoading, isPending, label },
    actions: { addMember: canAdd ? addMember : undefined, removeMember: canRemove ? removeMember : undefined, retry },
  };
}
