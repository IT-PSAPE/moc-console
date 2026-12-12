import { moc } from "@/lib/moc-client"
import type { User } from "@moc/types/requests/assignee"
import { getCurrentWorkspaceId } from "./current-workspace"

// duty is request-only: checklist-item assignment carries no duty label.
export type ResolvedAssignee = User & { duty?: string }
export type ChecklistAssignments = { members: ResolvedAssignee[]; items: Map<string, ResolvedAssignee[]> }

export async function fetchAssigneesByChecklistId(checklistId: string, capturedWorkspaceId?: string): Promise<ChecklistAssignments> {
  const workspaceId = capturedWorkspaceId ?? await getCurrentWorkspaceId()
  const { members, items } = await moc.users.checklistAssignees(checklistId, workspaceId)
  return { members, items: new Map(Object.entries(items)) }
}

export async function fetchAllUsers(workspaceId?: string): Promise<User[]> {
  const resolvedWorkspaceId = workspaceId ?? await getCurrentWorkspaceId()
  return moc.users.all(resolvedWorkspaceId)
}
