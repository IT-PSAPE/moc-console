import { createMocClient } from "@moc/sdk"
import { createHeadStart } from "@/lib/head-start"
import { moc } from "@/lib/moc-client"
import type { Workspace, WorkspaceMembership } from "@moc/types/workspace"

export type WorkspaceDirectory = {
  workspaces: Workspace[]
  memberships: WorkspaceMembership[]
}

// The app's own client drops every answer that was requested before the session was
// known. This one keeps it, and `fetchWorkspaceDirectory` checks whose answer it is.
export const workspaceDirectoryHeadStart = createHeadStart<WorkspaceDirectory>(() => createMocClient("").workspaces.directory())

export async function fetchWorkspaceDirectory(userId: string, linkedWorkspaceId: string | null = null): Promise<WorkspaceDirectory> {
  const early = await workspaceDirectoryHeadStart.take()?.catch(() => null)
  const memberships = early?.memberships.filter((membership) => membership.userId === userId) ?? []
  // An invitation is accepted while the session is read, so the early answer can miss the workspace a link points to.
  const hasLinkedWorkspace = !linkedWorkspaceId || memberships.some((membership) => membership.workspaceId === linkedWorkspaceId)
  if (early && memberships.length > 0 && hasLinkedWorkspace) return early
  return moc.workspaces.directory()
}
