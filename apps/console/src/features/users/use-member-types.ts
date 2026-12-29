import { useCallback, useEffect } from "react";
import type { MemberType } from "@moc/notifications";
import { useWorkspace } from "@/lib/workspace-context";
import { useWorkspaceResource } from "@/hooks/use-workspace-resource";
import { useFeedback } from "@moc/ui/components/feedback/feedback-provider";
import { assignMemberType, fetchMemberTypes, saveMemberTypeAndFetch } from "./member-type-service";
import { isCurrentWorkspaceCacheScope } from '@/data/workspace-cache-scope';
import { loadWorkspaceResource } from '@/data/workspace-resource-cache';
import { queueWorkspaceMutation } from '@/data/workspace-mutation-queue';
import { useTaskLifetime } from '@/hooks/use-task-lifetime';
import { getErrorMessage } from "@moc/utils/get-error-message";

const emptyMemberTypes: MemberType[] = [];

export function useMemberTypes(onAssigned: (userId: string, typeId: string) => void | Promise<void>) {
  const { currentWorkspaceId, role } = useWorkspace();
  const { toast } = useFeedback();
  const resource = useWorkspaceResource({ emptyValue: emptyMemberTypes, fetcher: fetchMemberTypes, resource: "member-types", workspaceId: currentWorkspaceId });
  const { data: types, error, cacheScope, invalidate } = resource;
  const { start, finish } = useTaskLifetime(`${currentWorkspaceId}:${cacheScope?.session}`);
  const showError = useCallback((error: unknown): void => {
    const task = start();
    if (!task.signal.aborted && cacheScope && isCurrentWorkspaceCacheScope(cacheScope)) toast({ title: "Couldn't update member type", description: getErrorMessage(error, "Try again"), variant: "error" });
    finish(task);
  }, [cacheScope, finish, start, toast]);

  useEffect(() => {
    if (error) showError(error);
  }, [error, showError]);

  const save = useCallback(async (name: string, id: string | null): Promise<MemberType> => {
    if (!currentWorkspaceId) throw new Error("No workspace selected");
    const normalizedName = name.trim();
    if (!normalizedName) throw new Error("Enter a member type name");
    if (!cacheScope) throw new Error('No workspace selected');
    return queueWorkspaceMutation(cacheScope, 'member-types', async () => {
      const { savedType } = await saveMemberTypeAndFetch(cacheScope.workspaceId, normalizedName, id);
      if (!isCurrentWorkspaceCacheScope(cacheScope)) return savedType;
      invalidate();
      const canonical = await loadWorkspaceResource(cacheScope.workspaceId, 'member-types', fetchMemberTypes, true).catch(() => undefined);
      return canonical?.find(type => type.id === savedType.id) ?? savedType;
    });
  }, [cacheScope, currentWorkspaceId, invalidate]);

  const assign = useCallback(async (userId: string, typeId: string): Promise<void> => {
    if (!currentWorkspaceId) throw new Error("No workspace selected");
    try {
      if (!cacheScope) throw new Error('No workspace selected');
      await queueWorkspaceMutation(cacheScope, `member-type:${userId}`, async () => {
        await assignMemberType(cacheScope.workspaceId, userId, typeId);
        if (isCurrentWorkspaceCacheScope(cacheScope)) await onAssigned(userId, typeId);
      });
    } catch (error) {
      showError(error);
      throw error;
    }
  }, [cacheScope, currentWorkspaceId, onAssigned, showError]);

  const create = useCallback((name: string) => save(name, null), [save]);
  const rename = useCallback((type: MemberType, name: string) => save(name, type.id), [save]);
  return { state: { types }, actions: { create, rename, assign }, meta: { canEdit: role?.can_update === true, workspaceId: currentWorkspaceId } };
}
