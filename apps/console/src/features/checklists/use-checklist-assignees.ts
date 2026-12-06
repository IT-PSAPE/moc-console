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
import { useTaskLifetime } from "@/hooks/use-task-lifetime";

const emptyAssigneesMap = new Map<string, ResolvedAssignee[]>();

export function useChecklistAssignees(checklistId: string) {
  const { currentWorkspaceId, role } = useWorkspace();
  const { generation } = useWorkspaceCacheLifecycle();
  const canCreate = role?.can_create === true;
  const canDelete = role?.can_delete === true;
  const lifetime = useTaskLifetime(`checklist-assignees:${currentWorkspaceId ?? ""}:${checklistId}`);
  const { toast, dismissToast } = useFeedback();
  const failureToastIds = useRef(new Map<string, string>());
  const permissionsRef = useRef({ canCreate, canDelete });
  permissionsRef.current = { canCreate, canDelete };
  const fetcher = useCallback((workspaceId: string) => workspaceId ? fetchAssigneesByChecklistId(checklistId, workspaceId) : Promise.resolve(emptyAssigneesMap), [checklistId]);
  const resource = useWorkspaceResource({ emptyValue: emptyAssigneesMap, fetcher, resource: `checklist-assignees:${checklistId}`, workspaceId: currentWorkspaceId, enabled: Boolean(checklistId) });
  const { invalidate, cacheScope, data: assigneesMap, error, isFetching, isLoading, load } = resource;

  useEffect(() => () => {
    for (const id of failureToastIds.current.values()) dismissToast(id);
    failureToastIds.current.clear();
  }, [cacheScope?.session, cacheScope?.workspaceId, cacheScope?.revision, canCreate, canDelete, checklistId, dismissToast, generation]);

  const dismissFailure = useCallback((key: string): void => {
    const id = failureToastIds.current.get(key);
    if (!id) return;
    dismissToast(id);
    failureToastIds.current.delete(key);
  }, [dismissToast]);

  const change = useCallback(async (mutate: (itemId: string, userId: string, scope: WorkspaceCacheScope) => Promise<void>, itemId: string, userId: string, title: string, retrying = false): Promise<void> => {
    const task = lifetime.start();
    const failureKey = `checklist-assignee:${cacheScope?.workspaceId ?? "none"}:${checklistId}:${itemId}:${userId}:${title}`;
    const isAdding = mutate === addChecklistItemAssignee;
    const canChange = isAdding ? permissionsRef.current.canCreate : permissionsRef.current.canDelete;
    if (task.signal.aborted || !cacheScope || !isCurrentWorkspaceCacheScope(cacheScope) || getCurrentWorkspaceGeneration() !== generation || !canChange) {
      lifetime.finish(task);
      dismissFailure(failureKey);
      return;
    }
    try {
      await mutate(itemId, userId, cacheScope);
      dismissFailure(failureKey);
    } catch (error) {
      if (!task.signal.aborted && cacheScope && isCurrentWorkspaceCacheScope(cacheScope) && getCurrentWorkspaceGeneration() === generation) {
        if (retrying) throw error;
        const id = toast({
          title,
          description: getErrorMessage(error, "The assignee could not be changed."),
          variant: "error",
          dedupeKey: failureKey,
          retry: () => change(mutate, itemId, userId, title, true),
        });
        failureToastIds.current.set(failureKey, id);
      }
    } finally {
      invalidate();
      lifetime.finish(task);
    }
  }, [cacheScope, checklistId, dismissFailure, generation, invalidate, lifetime, toast]);

  const add = useCallback((itemId: string, userId: string) => change(addChecklistItemAssignee, itemId, userId, "Couldn't add assignee"), [change]);
  const remove = useCallback((itemId: string, userId: string) => change(removeChecklistItemAssignee, itemId, userId, "Couldn't remove assignee"), [change]);
  const retry = useCallback(() => { void load(true); }, [load]);

  return {
    state: {
      assigneesMap,
      error: error ? getErrorMessage(error, "Could not load checklist assignees.") : null,
      isFetching,
      isLoading,
    },
    actions: { add, remove, retry },
  };
}
