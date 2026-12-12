import { useWorkspaceCacheLifecycle } from '@/hooks/use-workspace-cache-lifecycle'
import { useCallback, useEffect, useRef } from "react";
import { fetchAssigneesByChecklistId, type ResolvedAssignee } from "@/data/fetch-assignees";
import { addChecklistItemAssignee, removeChecklistItemAssignee } from "@/data/mutate-checklist-assignees";
import { useWorkspaceResource } from "@/hooks/use-workspace-resource";
import { useWorkspace } from "@/lib/workspace-context";
import { useFeedback } from "@moc/ui/components/feedback/feedback-provider";
import { getErrorMessage } from "@moc/utils/get-error-message";
import { getCurrentWorkspaceGeneration } from "@/data/current-workspace";
import { isCurrentWorkspaceCacheScope, type WorkspaceCacheScope } from "@/data/workspace-cache-scope";
import { applyAssignment, assignmentUserId, usePendingAssignments, type AssignmentEdit } from "@/features/assignees/use-pending-assignments";
import { useTaskLifetime } from "@/hooks/use-task-lifetime";

const emptyAssigneesMap = new Map<string, ResolvedAssignee[]>();

type ChecklistAssigneeAccess = {
  checklistId: string;
  workspaceId: string | null;
  cacheScope: WorkspaceCacheScope | null;
  generation: number;
  canRead: boolean;
  canCreate: boolean;
  canDelete: boolean;
  version: number;
};

function hasSameScope(left: WorkspaceCacheScope | null, right: WorkspaceCacheScope | null): boolean {
  return Boolean(left && right && left.workspaceId === right.workspaceId && left.session === right.session && left.revision === right.revision);
}

export function useChecklistAssignees(checklistId: string) {
  const { currentWorkspaceId, role } = useWorkspace();
  const { generation } = useWorkspaceCacheLifecycle();
  const canRead = role?.can_read === true;
  const canCreate = role?.can_create === true;
  const canDelete = role?.can_delete === true;
  const lifetime = useTaskLifetime(`checklist-assignees:${currentWorkspaceId ?? ""}:${checklistId}`);
  const { toast, dismissToast } = useFeedback();
  const failureToastIds = useRef(new Map<string, string>());
  const fetcher = useCallback((workspaceId: string) => workspaceId ? fetchAssigneesByChecklistId(checklistId, workspaceId) : Promise.resolve(emptyAssigneesMap), [checklistId]);
  const resource = useWorkspaceResource({ emptyValue: emptyAssigneesMap, fetcher, resource: `checklist-assignees:${checklistId}`, workspaceId: currentWorkspaceId, enabled: Boolean(checklistId) });
  const { invalidate, updateData, cacheScope, data: confirmed, error, isFetching, isLoading, load } = resource;
  const accessKey = JSON.stringify([checklistId, currentWorkspaceId, cacheScope?.workspaceId, cacheScope?.session, cacheScope?.revision, generation, canRead, canCreate, canDelete]);
  const accessVersion = useRef({ key: accessKey, value: 0 });
  if (accessVersion.current.key !== accessKey) accessVersion.current = { key: accessKey, value: accessVersion.current.value + 1 };
  const access: ChecklistAssigneeAccess = { checklistId, workspaceId: currentWorkspaceId, cacheScope, generation, canRead, canCreate, canDelete, version: accessVersion.current.value };
  const accessRef = useRef(access);
  accessRef.current = access;
  const { pending, begin, finish } = usePendingAssignments(access.version);
  const assigneesMap = new Map(confirmed);
  const pendingIds = new Map<string, Set<string>>();
  for (const { entityId, userId, edit } of pending) {
    assigneesMap.set(entityId, applyAssignment(assigneesMap.get(entityId) ?? [], edit));
    const ids = pendingIds.get(entityId) ?? new Set<string>();
    ids.add(userId);
    pendingIds.set(entityId, ids);
  }

  useEffect(() => () => {
    for (const id of failureToastIds.current.values()) dismissToast(id);
    failureToastIds.current.clear();
  }, [cacheScope?.session, cacheScope?.workspaceId, cacheScope?.revision, currentWorkspaceId, canRead, canCreate, canDelete, checklistId, dismissToast, generation]);

  const dismissFailure = useCallback((key: string): void => {
    const id = failureToastIds.current.get(key);
    if (!id) return;
    dismissToast(id);
    failureToastIds.current.delete(key);
  }, [dismissToast]);

  const change = useCallback(async (itemId: string, edit: AssignmentEdit, retrying = false, expected: ChecklistAssigneeAccess = accessRef.current): Promise<void> => {
    const task = lifetime.start();
    const userId = assignmentUserId(edit);
    const isAdding = edit.kind === "add";
    const title = isAdding ? "Couldn't add assignee" : "Couldn't remove assignee";
    const failureKey = `checklist-assignee:${expected.workspaceId ?? "none"}:${expected.checklistId}:${itemId}:${userId}:${title}`;
    const canChange = isAdding ? expected.canCreate : expected.canDelete;
    const isAllowed = () => {
      const latest = accessRef.current;
      const latestPermission = isAdding ? latest.canCreate : latest.canDelete;
      return !task.signal.aborted && expected.version === latest.version && expected.canRead && latest.canRead && canChange && latestPermission
        && expected.checklistId === latest.checklistId && expected.workspaceId !== null && expected.workspaceId === latest.workspaceId
        && hasSameScope(expected.cacheScope, latest.cacheScope)
        && expected.generation === latest.generation && expected.generation === getCurrentWorkspaceGeneration()
        && Boolean(expected.cacheScope && isCurrentWorkspaceCacheScope(expected.cacheScope));
    };
    if (!expected.cacheScope || !isAllowed()) {
      lifetime.finish(task);
      dismissFailure(failureKey);
      return;
    }
    const entry = begin(itemId, edit);
    if (!entry) {
      lifetime.finish(task);
      return;
    }
    try {
      const mutate = isAdding ? addChecklistItemAssignee : removeChecklistItemAssignee;
      await mutate(itemId, userId, expected.cacheScope);
      if (isAllowed()) {
        updateData(current => new Map(current).set(itemId, applyAssignment(current.get(itemId) ?? [], edit)));
        dismissFailure(failureKey);
      }
    } catch (error) {
      if (isAllowed()) {
        if (retrying) throw error;
        const id = toast({
          title,
          description: getErrorMessage(error, "The assignee could not be changed."),
          variant: "error",
          dedupeKey: failureKey,
          retry: () => change(itemId, edit, true, expected),
        });
        failureToastIds.current.set(failureKey, id);
      }
    } finally {
      finish(entry);
      invalidate();
      lifetime.finish(task);
    }
  }, [begin, dismissFailure, finish, invalidate, lifetime, toast, updateData]);

  const add = useCallback((itemId: string, member: ResolvedAssignee) => change(itemId, { kind: "add", member }), [change]);
  const remove = useCallback((itemId: string, userId: string) => change(itemId, { kind: "remove", userId }), [change]);
  const retry = useCallback(() => { void load(true); }, [load]);

  return {
    state: {
      assigneesMap,
      pendingIds,
      error: error ? getErrorMessage(error, "Could not load checklist assignees.") : null,
      isFetching,
      isLoading,
    },
    actions: { add, remove, retry },
  };
}
