import { useCallback, useEffect, useRef } from "react";
import { getCurrentWorkspaceGeneration } from "@/data/current-workspace";
import type { ResolvedAssignee } from "@/data/fetch-assignees";
import { fetchAssigneesByRequestId, requestAssigneesResource } from "@/data/fetch-request-assignees";
import { changeRequestAssignee } from "@/data/mutate-request-assignees";
import { isCurrentWorkspaceCacheScope, type WorkspaceCacheScope } from "@/data/workspace-cache-scope";
import { applyAssignment, assignmentUserId, usePendingAssignments, type AssignmentEdit } from "@/features/assignees/use-pending-assignments";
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
type AssignmentAccess = {
  cacheScope: WorkspaceCacheScope | null;
  workspaceId: string | null;
  generation: number;
  requestId: string;
  canRead: boolean;
  canAdd: boolean;
  canRemove: boolean;
  version: number;
};

function hasSameScope(left: WorkspaceCacheScope | null, right: WorkspaceCacheScope | null): boolean {
  return Boolean(left && right && left.workspaceId === right.workspaceId && left.session === right.session && left.revision === right.revision);
}

export function useRequestAssignees(requestId: string, { enabled, isBusy }: UseRequestAssigneesOptions) {
  const { currentWorkspaceId, role } = useWorkspace();
  const { toast, dismissToast } = useFeedback();
  const failureToastIds = useRef(new Map<string, string>());
  const undoKeys = useRef(new Set<string>());
  const notifyUndo = useUndoNotification();
  const canRead = enabled && role?.can_read === true;
  const canAdd = canRead && role?.can_create === true;
  const canRemove = canRead && role?.can_delete === true;
  const fetcher = useCallback((workspaceId: string) => fetchAssigneesByRequestId(requestId, workspaceId), [requestId]);
  const resourceName = requestAssigneesResource(requestId);
  const resource = useWorkspaceResource({ emptyValue: emptyAssignees, fetcher, resource: resourceName, workspaceId: currentWorkspaceId, enabled: canRead && Boolean(requestId) });
  const { cacheScope, load, data: confirmed, error, isLoading, isFetching } = resource;
  const operation = useExclusiveTask(`${currentWorkspaceId ?? ""}:${resourceName}`);
  const isPending = operation.state.isPending || isBusy;
  const generation = getCurrentWorkspaceGeneration();
  const accessKey = JSON.stringify([cacheScope?.workspaceId, cacheScope?.session, cacheScope?.revision, currentWorkspaceId, generation, requestId, enabled, canRead, canAdd, canRemove]);
  const accessVersion = useRef({ key: accessKey, value: 0 });
  if (accessVersion.current.key !== accessKey) accessVersion.current = { key: accessKey, value: accessVersion.current.value + 1 };
  const access: AssignmentAccess = { cacheScope, workspaceId: currentWorkspaceId, generation, requestId, canRead, canAdd, canRemove, version: accessVersion.current.value };
  const accessRef = useRef(access);
  accessRef.current = access;
  const { pending, begin, finish } = usePendingAssignments(access.version);
  const assignees = pending.reduce((current, entry) => applyAssignment(current, entry.edit), confirmed);

  useEffect(() => () => {
    for (const id of failureToastIds.current.values()) dismissToast(id);
    failureToastIds.current.clear();
    for (const key of undoKeys.current) dismissUndoFor(key);
    undoKeys.current.clear();
  }, [cacheScope?.session, cacheScope?.workspaceId, cacheScope?.revision, currentWorkspaceId, generation, requestId, enabled, canRead, canAdd, canRemove, dismissToast]);

  function isAccessCurrent(expected: AssignmentAccess, kind: AssignmentChange["kind"]): boolean {
    const latest = accessRef.current;
    const latestPermission = kind === "add" ? latest.canAdd : latest.canRemove;
    const expectedPermission = kind === "add" ? expected.canAdd : expected.canRemove;
    return expected.version === latest.version && expectedPermission && latestPermission && expected.canRead && latest.canRead
      && expected.requestId === requestId && latest.requestId === expected.requestId
      && expected.workspaceId !== null && expected.workspaceId === latest.workspaceId
      && expected.generation === latest.generation && expected.generation === getCurrentWorkspaceGeneration()
      && hasSameScope(expected.cacheScope, latest.cacheScope)
      && Boolean(expected.cacheScope && isCurrentWorkspaceCacheScope(expected.cacheScope));
  }

  function dismissFailure(key: string): void {
    const id = failureToastIds.current.get(key);
    if (!id) return;
    dismissToast(id);
    failureToastIds.current.delete(key);
  }

  function dismissUndo(key: string): void {
    dismissUndoFor(key);
    undoKeys.current.delete(key);
  }

  function retry(): void {
    void load(true);
  }

  async function change(edit: AssignmentEdit, retrying = false, expected: AssignmentAccess = accessRef.current): Promise<void> {
    const userId = assignmentUserId(edit);
    const adding = edit.kind === "add";
    const next: AssignmentChange = adding ? { kind: "add", duty: "" } : { kind: "remove" };
    const noticeKey = `${expected.workspaceId ?? "none"}:${expected.requestId}:${userId}`;
    const failureKey = `request-assignee:${noticeKey}:${adding ? "add" : "remove"}`;
    if (!isAccessCurrent(expected, next.kind)) {
      dismissFailure(failureKey);
      dismissUndo(noticeKey);
      return;
    }
    if (!retrying && isPending) return;

    await operation.actions.run(async (signal) => {
      const canProceed = () => !signal.aborted && isAccessCurrent(expected, next.kind);
      const entry = begin(requestId, edit);
      if (!entry) return;
      try {
        if (!canProceed() || !expected.cacheScope) {
          dismissFailure(failureKey);
          dismissUndo(noticeKey);
          return;
        }
        const { changed, member } = await changeRequestAssignee(expected.cacheScope, expected.requestId, userId, next, canProceed);
        if (!canProceed()) {
          dismissFailure(failureKey);
          dismissUndo(noticeKey);
          return;
        }
        dismissFailure(failureKey);
        dismissUndo(noticeKey);
        if (!changed || !member) return;
        const title = `${adding ? "Assigned" : "Removed"} ${member.name}`;
        const reverse: AssignmentChange = adding ? { kind: "remove" } : { kind: "add", duty: member.duty ?? "" };
        if (isAccessCurrent(expected, reverse.kind)) {
          undoKeys.current.add(noticeKey);
          notifyUndo(title, function undoChange() {
            undoKeys.current.delete(noticeKey);
            void undo(reverse, expected, noticeKey);
          }, undefined, noticeKey);
        } else {
          toast({ title, variant: "success" });
        }
      } catch (failure) {
        if (signal.aborted || !isAccessCurrent(expected, next.kind)) {
          dismissFailure(failureKey);
          dismissUndo(noticeKey);
          return;
        }
        if (retrying) throw failure;
        const id = toast({
          title: adding ? "Couldn't assign member" : "Couldn't remove member",
          description: getErrorMessage(failure, "Try again."),
          variant: "error",
          dedupeKey: failureKey,
          retry: () => change(edit, true, expected),
        });
        failureToastIds.current.set(failureKey, id);
      } finally {
        finish(entry);
      }
    });

    async function undo(reverse: AssignmentChange, undoAccess: AssignmentAccess, key: string): Promise<void> {
      const canUndo = () => isAccessCurrent(undoAccess, reverse.kind);
      if (!canUndo() || !undoAccess.cacheScope) {
        dismissUndo(key);
        return;
      }
      try {
        await changeRequestAssignee(undoAccess.cacheScope, undoAccess.requestId, userId, reverse, canUndo);
      } catch (failure) {
        if (canUndo()) toast({ title: "Couldn't undo assignment change", description: getErrorMessage(failure, "Try again."), variant: "error" });
      }
    }
  }

  function addMember(member: ResolvedAssignee): void {
    if (canAdd) void change({ kind: "add", member });
  }

  function removeMember(userId: string): void {
    if (canRemove) void change({ kind: "remove", userId });
  }

  const label = assignees.length ? formatAssigneeCount(assignees.length) : canAdd ? "Assign members…" : "No assignees";

  return {
    state: { assignees, error, isFetching, isLoading, isPending, label },
    actions: { addMember: canAdd ? addMember : undefined, removeMember: canRemove ? removeMember : undefined, retry },
  };
}
