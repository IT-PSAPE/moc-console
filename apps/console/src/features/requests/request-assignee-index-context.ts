import { createContext, useContext } from "react";
import type { RequestAssigneeIndex } from "@/data/fetch-request-assignees";
import type { RequestAssigneeSummary } from "@moc/types/requests/assignee";

const noAssignees: RequestAssigneeSummary[] = [];

/** Shares the Requests page's single assignee query with its rows and cards. */
export const RequestAssigneeIndexContext = createContext<RequestAssigneeIndex>({});

export function useRequestAssigneeSummaries(requestId: string): RequestAssigneeSummary[] {
  return useContext(RequestAssigneeIndexContext)[requestId] ?? noAssignees;
}
