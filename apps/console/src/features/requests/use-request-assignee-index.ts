import { useCallback } from "react";
import { fetchRequestAssigneeIndex, requestAssigneeIndexResource, type RequestAssigneeIndex } from "@/data/fetch-request-assignees";
import { useWorkspaceResource } from "@/hooks/use-workspace-resource";
import { useWorkspace } from "@/lib/workspace-context";

const emptyIndex: RequestAssigneeIndex = {};

/** One cached query for every request's assignees, so rows and views never fetch per request. */
export function useRequestAssigneeIndex() {
  const { currentWorkspaceId, role } = useWorkspace();
  const { data: index, error, isFetching, isInitialLoading, load } = useWorkspaceResource({
    emptyValue: emptyIndex,
    fetcher: fetchRequestAssigneeIndex,
    resource: requestAssigneeIndexResource,
    workspaceId: currentWorkspaceId,
    enabled: role?.can_read === true,
  });

  const retry = useCallback(async () => {
    await load(true);
  }, [load]);

  return { state: { index, error, isFetching, isInitialLoading }, actions: { retry } };
}
