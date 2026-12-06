import { moc } from "@/lib/moc-client";
import type { RequestAssigneeSummary } from "@moc/types/requests/assignee";
import { getCurrentWorkspaceId } from "./current-workspace";

/** Assignees of every request in the workspace, keyed by request id. Requests without assignees are absent. */
export type RequestAssigneeIndex = Record<string, RequestAssigneeSummary[]>;

export async function fetchRequestAssigneeIndex(workspaceId?: string): Promise<RequestAssigneeIndex> {
  const resolvedWorkspaceId = workspaceId ?? await getCurrentWorkspaceId();
  return moc.requests.listAssignees(resolvedWorkspaceId);
}
