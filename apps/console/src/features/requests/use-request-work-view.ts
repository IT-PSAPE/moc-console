import { useCurrentTime } from "@moc/ui/hooks/use-current-time";
import { useMemo } from "react";
import { useViewQuery } from "@/hooks/use-view-query";
import { useAuth } from "@/lib/auth-context";
import { useWorkspace } from "@/lib/workspace-context";
import { filterRequestsForWorkView, getRequestWorkViewOptions } from "./request-work-view";
import { useRequestAssigneeIndex } from "./use-request-assignee-index";
import type { Request } from "@moc/types/requests";

export function useRequestWorkView(requests: Request[]) {
  const today = useCurrentTime("day");
  const { role } = useWorkspace();
  const { user } = useAuth();
  const options = getRequestWorkViewOptions(role?.can_create === true);
  const [view, setView] = useViewQuery(options.map(({ value }) => value), "all", "workView", role?.can_read === true);
  const { state: { index, error, isFetching, isInitialLoading }, actions: { retry } } = useRequestAssigneeIndex();
  const userId = user?.id;
  const usesAssignments = view === "assigned" || view === "unassigned";

  const assignment = useMemo(() => {
    const mine = new Set<string>();
    const anyone = new Set<string>();
    for (const [requestId, members] of Object.entries(index)) {
      if (members.length > 0) anyone.add(requestId);
      if (userId && members.some((member) => member.id === userId)) mine.add(requestId);
    }
    return { mine, anyone };
  }, [index, userId]);

  function changeView(value: string): void {
    if (options.some((option) => option.value === value)) setView(value);
  }

  return {
    state: { visibleRequests: filterRequestsForWorkView(requests, view, assignment, today), assigneeIndex: index },
    actions: { changeView, retry },
    meta: { view, options, error: usesAssignments ? error : null, indexError: usesAssignments ? null : error, isFetching, isInitialLoading: usesAssignments && isInitialLoading },
  };
}
