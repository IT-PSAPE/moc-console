import { useCallback, useEffect } from "react";
import { fetchRequestAssigneeIndex, type RequestAssigneeIndex } from "@/data/fetch-request-assignees";
import { useWorkspaceResource } from "@/hooks/use-workspace-resource";
import { useWorkspace } from "@/lib/workspace-context";

const emptyIndex: RequestAssigneeIndex = {};

/** One cached query for every request's assignees, so rows and views never fetch per request. */
export function useRequestAssigneeIndex() {
  const { currentWorkspaceId } = useWorkspace();
  const { data: index, error, isLoading, isInitialLoading, load } = useWorkspaceResource({
    emptyValue: emptyIndex,
    fetcher: fetchRequestAssigneeIndex,
    resource: "requests:assignees",
    workspaceId: currentWorkspaceId,
  });

  useEffect(() => {
    void load();
  }, [load]);

  const retry = useCallback(async () => {
    await load(true);
  }, [load]);

  return { state: { index, error, isLoading, isInitialLoading }, actions: { retry } };
}
