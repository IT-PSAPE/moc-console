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

export async function fetchWorkspaceDirectory(userId: string): Promise<WorkspaceDirectory> {
  const early = await workspaceDirectoryHeadStart.take()?.catch(() => null)
  if (early?.memberships.some((membership) => membership.userId === userId)) return early
  return moc.workspaces.directory()
}
