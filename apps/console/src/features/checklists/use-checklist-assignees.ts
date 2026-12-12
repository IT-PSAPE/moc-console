import { useWorkspaceCacheLifecycle } from '@/hooks/use-workspace-cache-lifecycle'
import { useCallback, useEffect, useRef } from "react";
import { fetchAssigneesByChecklistId, type ChecklistAssignments, type ResolvedAssignee } from "@/data/fetch-assignees";
import { changeChecklistAssignment, clearChecklistAssignments, resetChecklistRun } from "@/data/mutate-checklist-assignees";
import { useWorkspaceResource } from "@/hooks/use-workspace-resource";
import { useWorkspace } from "@/lib/workspace-context";
import { useFeedback } from "@moc/ui/components/feedback/feedback-provider";
import { getErrorMessage } from "@moc/utils/get-error-message";
import { getCurrentWorkspaceGeneration } from "@/data/current-workspace";
import { isCurrentWorkspaceCacheScope, type WorkspaceCacheScope } from "@/data/workspace-cache-scope";
import { assignmentUserId, usePendingAssignments, type AssignmentEdit } from "@/features/assignees/use-pending-assignments";
import { useTaskLifetime } from "@/hooks/use-task-lifetime";
import { applyChecklistAssignment, rosterKey } from "./checklist-assignments";
import { useExclusiveTask } from "@/hooks/use-exclusive-task";
import { publishWorkspaceEntity } from "@/data/workspace-entity-cache";
import { getWorkspaceResourceState } from "@/data/workspace-resource-cache";
import type { Checklist } from "@moc/types/checklists";

const emptyAssignments: ChecklistAssignments = { items: new Map(), members: [] };

type ChecklistAssigneeAccess = {
  checklistId: string;
  workspaceId: string | null;
  cacheScope: WorkspaceCacheScope | null;
  generation: number;
  canRead: boolean;
  canCreate: boolean;
  canUpdate: boolean;
  canDelete: boolean;
  version: number;
};

function hasSameScope(left: WorkspaceCacheScope | null, right: WorkspaceCacheScope | null): boolean {
  return Boolean(left && right && left.workspaceId === right.workspaceId && left.session === right.session && left.revision === right.revision);
}

export function useChecklistAssignees(checklistId: string, activitySessionId: string, finishUpdates: (id: string) => Promise<void>) {
  const { currentWorkspaceId, role } = useWorkspace();
  const { generation } = useWorkspaceCacheLifecycle();
  const canRead = role?.can_read === true;
  const canCreate = role?.can_create === true;
  const canUpdate = role?.can_update === true;
  const canDelete = role?.can_delete === true;
  const lifetime = useTaskLifetime(`checklist-assignees:${currentWorkspaceId ?? ""}:${checklistId}`);
  const { toast, dismissToast } = useFeedback();
  const failureToastIds = useRef(new Map<string, string>());
  const fetcher = useCallback((workspaceId: string) => workspaceId ? fetchAssigneesByChecklistId(checklistId, workspaceId) : Promise.resolve(emptyAssignments), [checklistId]);
  const resource = useWorkspaceResource({ emptyValue: emptyAssignments, fetcher, resource: `checklist-assignees:${checklistId}`, workspaceId: currentWorkspaceId, enabled: canRead && Boolean(checklistId) });
  const { invalidate, updateData, cacheScope, data: confirmed, error, isFetching, isLoading, load } = resource;
  const accessKey = JSON.stringify([checklistId, activitySessionId, currentWorkspaceId, cacheScope?.workspaceId, cacheScope?.session, cacheScope?.revision, generation, canRead, canCreate, canUpdate, canDelete]);
  const accessVersion = useRef({ key: accessKey, value: 0 });
  if (accessVersion.current.key !== accessKey) accessVersion.current = { key: accessKey, value: accessVersion.current.value + 1 };
  const access: ChecklistAssigneeAccess = { checklistId, workspaceId: currentWorkspaceId, cacheScope, generation, canRead, canCreate, canUpdate, canDelete, version: accessVersion.current.value };
  const accessRef = useRef(access);
  accessRef.current = access;
  const { pending, begin, finish } = usePendingAssignments(access.version);
  const clearing = useExclusiveTask(accessKey);
  const clearingVersion = useRef<number | null>(null);
  let assignments = confirmed;
  const pendingIds = new Map<string, Set<string>>();
  for (const { entityId, userId, edit } of pending) {
    assignments = applyChecklistAssignment(assignments, entityId, edit);
    const ids = pendingIds.get(entityId) ?? new Set<string>();
    ids.add(userId);
    pendingIds.set(entityId, ids);
  }

  useEffect(() => () => {
    for (const id of failureToastIds.current.values()) dismissToast(id);
    failureToastIds.current.clear();
  }, [cacheScope?.session, cacheScope?.workspaceId, cacheScope?.revision, currentWorkspaceId, canRead, canCreate, canUpdate, canDelete, checklistId, dismissToast, generation]);

  const dismissFailure = useCallback((key: string): void => {
    const id = failureToastIds.current.get(key);
    if (!id) return;
    dismissToast(id);
    failureToastIds.current.delete(key);
  }, [dismissToast]);

  function canMutate(expected: ChecklistAssigneeAccess, adding: boolean): boolean {
    const latest = accessRef.current;
    return expected.version === latest.version && expected.canRead && latest.canRead
      && (adding ? expected.canCreate && latest.canCreate : expected.canDelete && latest.canDelete)
      && expected.checklistId === latest.checklistId && expected.workspaceId !== null && expected.workspaceId === latest.workspaceId
      && hasSameScope(expected.cacheScope, latest.cacheScope)
      && expected.generation === latest.generation && expected.generation === getCurrentWorkspaceGeneration()
      && Boolean(expected.cacheScope && isCurrentWorkspaceCacheScope(expected.cacheScope));
  }

  const change = useCallback(async (itemId: string, edit: AssignmentEdit, retrying = false, expected: ChecklistAssigneeAccess = accessRef.current): Promise<void> => {
    const task = lifetime.start();
    const userId = assignmentUserId(edit);
    const isAdding = edit.kind === "add";
    const target = itemId === rosterKey ? "checklist member" : "assignee";
    const title = `Couldn't ${isAdding ? "add" : "remove"} ${target}`;
    const failureKey = `checklist-assignee:${expected.workspaceId ?? "none"}:${expected.checklistId}:${itemId}:${userId}:${title}`;
    function isAllowed(): boolean {
      return !task.signal.aborted && canMutate(expected, isAdding) && clearingVersion.current !== expected.version;
    }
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
      // An item created moments ago may still be waiting for its first save.
      if (itemId !== rosterKey && isAdding) await finishUpdates(expected.checklistId);
      // Closing the editor may stop its UI work while the save finishes.
      // Complete the accepted write only if its workspace and permissions still match.
      if (!canMutate(expected, isAdding) || clearingVersion.current === expected.version) return;
      await changeChecklistAssignment(expected.cacheScope, expected.checklistId, itemId === rosterKey ? null : itemId, userId, edit.kind, activitySessionId);
      if (isAllowed()) {
        updateData(current => applyChecklistAssignment(current, itemId, edit));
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
  }, [activitySessionId, begin, dismissFailure, finish, finishUpdates, invalidate, lifetime, toast, updateData]);

  async function reset(target: "run" | "assignments"): Promise<void> {
    const captured = access;
    await clearing.actions.run(async signal => {
      const scope = captured.cacheScope;
      if (!scope || !canMutate(captured, false) || pending.length || (target === "run" && !captured.canUpdate)) {
        throw new Error("Refresh this checklist before resetting it.");
      }
      clearingVersion.current = captured.version;
      try {
        if (target === "run") {
          await finishUpdates(captured.checklistId);
          if (signal.aborted || !canMutate(captured, false)) return;
          const runs = getWorkspaceResourceState<Checklist[]>(scope.workspaceId, "checklists").data;
          const latest = runs?.find(item => item.id === captured.checklistId);
          if (!latest) throw new Error("Refresh this checklist before resetting it.");
          const result = await resetChecklistRun(scope, captured.checklistId, latest.updatedAt, activitySessionId);
          if (isCurrentWorkspaceCacheScope(scope)) publishWorkspaceEntity(scope, "checklists", result.checklist);
        } else {
          await clearChecklistAssignments(scope, captured.checklistId, activitySessionId);
        }
        if (!signal.aborted && canMutate(captured, false)) {
          updateData(current => ({ ...current, items: new Map() }));
          for (const key of failureToastIds.current.keys()) dismissFailure(key);
        }
      } finally {
        if (clearingVersion.current === captured.version) clearingVersion.current = null;
        invalidate();
      }
    });
  }

  function clearAssignments(): Promise<void> { return reset("assignments"); }
  function resetRun(): Promise<void> { return reset("run"); }

  function addMember(member: ResolvedAssignee): void {
    void change(rosterKey, { kind: "add", member });
  }

  function removeMember(userId: string): void {
    if ([...assignments.items.values()].some(assignees => assignees.some(person => person.id === userId))) {
      toast({ title: "Remove their item assignments first", variant: "error" });
      return;
    }
    void change(rosterKey, { kind: "remove", userId });
  }

  const add = useCallback((itemId: string, member: ResolvedAssignee) => change(itemId, { kind: "add", member }), [change]);
  const remove = useCallback((itemId: string, userId: string) => change(itemId, { kind: "remove", userId }), [change]);
  const retry = useCallback(() => { void load(true); }, [load]);

  const canClear = canDelete && !isLoading && !error && !pending.length && !clearing.state.isPending;
  return {
    state: {
      assigneesMap: assignments.items,
      members: assignments.members,
      memberLabel: assignments.members.length ? `${assignments.members.length} ${assignments.members.length === 1 ? "member" : "members"}` : canCreate ? "Add members…" : "No members",
      memberPendingIds: new Set(pending.map(entry => entry.userId)),
      isClearing: clearing.state.isPending,
      canReset: canUpdate && canClear,
      canClear: canClear && assignments.items.size > 0,
      pendingIds,
      error: error ? getErrorMessage(error, "Could not load checklist assignees.") : null,
      isFetching,
      isLoading,
    },
    actions: { add, remove, retry, clearAssignments, resetRun, addMember: canCreate ? addMember : undefined, removeMember: canDelete ? removeMember : undefined },
    meta: { activitySessionId },
  };
}
