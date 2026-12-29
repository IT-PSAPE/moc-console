import { useAuth } from "@/lib/auth-context"
import type { MouseEvent } from "react"
import { useWorkspace } from "@/lib/workspace-context"
import { useFeedback } from "@moc/ui/components/feedback/feedback-provider"
import type { Workspace } from "@moc/types/workspace"

export function useWorkspaceSwitcher() {
  const { profile, user } = useAuth()
  // The session knows the name before the profile arrives, so the avatar does not change letters.
  const { name = "", surname = "" } = profile ?? user ?? {}
  const displayName = `${name} ${surname}`.trim() || user?.email || "Your account"
  const initials = `${name[0] ?? ""}${surname[0] ?? ""}` || (user?.email[0] ?? "?").toUpperCase()
  const { workspaces, currentWorkspace, currentWorkspaceId, setCurrentWorkspaceId, role } = useWorkspace()
  const roleName = role?.name ? role.name[0].toUpperCase() + role.name.slice(1).toLowerCase() : ""
  const { toast } = useFeedback()

  function notifyWorkspaceSwitch(workspace: Workspace): void {
    toast({ title: "Workspace switched", description: `Now viewing ${workspace.name}.`, variant: "success" })
  }

  function selectWorkspace(event: MouseEvent<HTMLElement>): void {
    const workspaceId = event.currentTarget.dataset.workspaceId
    if (workspaceId) setCurrentWorkspaceId(workspaceId, notifyWorkspaceSwitch)
  }

  return {
    actions: { selectWorkspace },
    meta: { displayName, roleName, initials, avatarUrl: profile?.avatarUrl ?? "", email: user?.email ?? "", workspaces: workspaces.map(workspace => ({ ...workspace, initials: workspace.name.slice(0, 1).toUpperCase() })), currentWorkspaceId, workspaceName: currentWorkspace?.name ?? "MOC Console", currentWorkspaceInitials: (currentWorkspace?.name.slice(0, 1) ?? "M").toUpperCase() },
  }
}
