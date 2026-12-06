import { moc } from "@/lib/moc-client";
import type { RequestAssigneeSummary } from "@moc/types/requests/assignee";
import type { ResolvedAssignee } from "./fetch-assignees";

/** Assignees of every request in the workspace, keyed by request id. Requests without assignees are absent. */
export type RequestAssigneeIndex = Record<string, RequestAssigneeSummary[]>;

export const requestAssigneeIndexResource = "requests:assignees";

export function requestAssigneesResource(requestId: string): string {
  return `request-assignees:${requestId}`;
}

function compareAssignees(left: RequestAssigneeSummary, right: RequestAssigneeSummary): number {
  return left.name.localeCompare(right.name) || left.surname.localeCompare(right.surname) || left.id.localeCompare(right.id);
}

function normalizeAssignees<T extends RequestAssigneeSummary>(assignees: T[]): T[] {
  const members = new Map<string, T>();
  // Older requests may have multiple duty entries for the same member.
  for (const assignee of assignees) if (!members.has(assignee.id)) members.set(assignee.id, assignee);
  return [...members.values()].sort(compareAssignees);
}

export async function fetchRequestAssigneeIndex(workspaceId: string): Promise<RequestAssigneeIndex> {
  const index = await moc.requests.listAssignees(workspaceId);
  for (const requestId of Object.keys(index)) index[requestId] = normalizeAssignees(index[requestId]);
  return index;
}

export async function fetchAssigneesByRequestId(requestId: string, workspaceId: string): Promise<ResolvedAssignee[]> {
  return normalizeAssignees(await moc.users.requestAssignees(requestId, workspaceId));
}
