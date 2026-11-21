import { useCurrentTime } from "@moc/ui/hooks/use-current-time";
import { useCallback, useEffect, useMemo } from "react";
import { fetchAssignedRequestIds } from "@/data/fetch-assigned-request-ids";
import { useWorkspaceResource } from "@/hooks/use-workspace-resource";
import { useViewQuery } from "@/hooks/use-view-query";
import { useAuth } from "@/lib/auth-context";
import { useWorkspace } from "@/lib/workspace-context";
import { filterRequestsForWorkView, getRequestWorkViewLoadingState, type RequestWorkView } from "./request-work-view";
import { useRequestAssigneeIndex } from "./use-request-assignee-index";
import type { Request } from "@moc/types/requests";

const workViews = ["all", "assigned", "unassigned", "due-soon", "attention"] as const;
const emptyIds: string[] = [];

export function useRequestWorkView(requests: Request[]) {
  const today = useCurrentTime("day");
  const { currentWorkspaceId } = useWorkspace();
  const { user } = useAuth();
  const [requestedView, setView] = useViewQuery(workViews, "all", "workView");
  const view = requestedView as RequestWorkView;
  const assignedResource = `requests:assigned:${user?.id ?? "signed-out"}`;
  const { data: assignedIds, error, isLoading, isInitialLoading, load } = useWorkspaceResource({
    emptyValue: emptyIds,
    fetcher: fetchAssignedRequestIds,
    resource: assignedResource,
    workspaceId: currentWorkspaceId,
  });

  const assignees = useRequestAssigneeIndex();
  const { retry: retryAssignees } = assignees.actions;

  useEffect(() => {
    void load();
  }, [load]);

  const retry = useCallback(async () => {
    await Promise.all([load(true), retryAssignees()]);
  }, [load, retryAssignees]);

  const assignment = useMemo(() => ({ mine: new Set(assignedIds), anyone: new Set(Object.keys(assignees.state.index)) }), [assignedIds, assignees.state.index]);
  const visibleRequests = filterRequestsForWorkView(requests, view, assignment, today);
  const loadingState = getRequestWorkViewLoadingState(view, view === "unassigned" ? assignees.state.isLoading : isLoading, isInitialLoading);
  const viewError = view === "assigned" ? error : view === "unassigned" ? assignees.state.error : null;

  return {
    state: { visibleRequests, assigneeIndex: assignees.state.index },
    actions: { changeView: setView, retry },
    meta: { view, error: viewError, ...loadingState },
  };
}
