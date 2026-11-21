import { useWorkspaceCacheLifecycle } from '@/hooks/use-workspace-cache-lifecycle'
import { useCallback, useEffect } from "react";
import { fetchAssigneesByChecklistId, type ResolvedAssignee } from "@/data/fetch-assignees";
import { addChecklistItemAssignee, removeChecklistItemAssignee } from "@/data/mutate-checklist-assignees";
import { useWorkspaceResource } from "@/hooks/use-workspace-resource";
import { useWorkspace } from "@/lib/workspace-context";
import { useFeedback } from "@moc/ui/components/feedback/feedback-provider";
import { getErrorMessage } from "@moc/utils/get-error-message";
import { getCurrentWorkspaceGeneration } from "@/data/current-workspace";
import { isCurrentWorkspaceCacheScope } from "@/data/workspace-cache-scope";
import { useTaskLifetime } from "@/hooks/use-task-lifetime";

const emptyAssigneesMap = new Map<string, ResolvedAssignee[]>();

export function useChecklistAssignees(checklistId: string) {
  const { currentWorkspaceId } = useWorkspace();
  const { generation } = useWorkspaceCacheLifecycle();
  const lifetime = useTaskLifetime(`checklist-assignees:${currentWorkspaceId ?? ""}:${checklistId}`);
  const { toast } = useFeedback();
  const fetcher = useCallback((workspaceId: string) => workspaceId ? fetchAssigneesByChecklistId(checklistId, workspaceId) : Promise.resolve(emptyAssigneesMap), [checklistId]);
  const resource = useWorkspaceResource({ emptyValue: emptyAssigneesMap, fetcher, resource: `checklist-assignees:${checklistId}`, workspaceId: currentWorkspaceId, enabled: Boolean(checklistId) });
  const { invalidate, cacheScope, data: assigneesMap, error } = resource;

  useEffect(() => {
    if (error) toast({ title: "Failed to load assignees", description: getErrorMessage(error, "Could not load checklist assignees."), variant: "error" });
  }, [error, toast]);

  const change = useCallback(async (mutate: (itemId: string, userId: string) => Promise<void>, itemId: string, userId: string, title: string) => {
    const task = lifetime.start();
    try {
      await mutate(itemId, userId);
    } catch (error) {
      if (!task.signal.aborted && cacheScope && isCurrentWorkspaceCacheScope(cacheScope) && getCurrentWorkspaceGeneration() === generation) {
        toast({ title, description: getErrorMessage(error, "The assignee could not be changed."), variant: "error" });
      }
    } finally {
      invalidate();
      lifetime.finish(task);
    }
  }, [cacheScope, generation, invalidate, lifetime, toast]);

  const add = useCallback((itemId: string, userId: string) => change(addChecklistItemAssignee, itemId, userId, "Failed to add assignee"), [change]);
  const remove = useCallback((itemId: string, userId: string) => change(removeChecklistItemAssignee, itemId, userId, "Failed to remove assignee"), [change]);

  return { state: { assigneesMap }, actions: { add, remove } };
}
