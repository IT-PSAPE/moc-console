import { fetchAllUsers } from "@/data/fetch-assignees";
import { useWorkspaceResource } from "@/hooks/use-workspace-resource";
import { useWorkspace } from "@/lib/workspace-context";
import type { User } from "@moc/types/requests";
import { useCallback } from "react";

const emptyMembers: User[] = [];

export function useMembers(enabled = true) {
  const { currentWorkspaceId } = useWorkspace();
  const { data: members, error, refreshError, isLoading, isFetching, load } = useWorkspaceResource({ emptyValue: emptyMembers, fetcher: fetchAllUsers, resource: "members", workspaceId: currentWorkspaceId, enabled });
  const retry = useCallback(() => load(true), [load]);

  return { members, isLoading, isFetching, error: error ?? refreshError, retry };
}
