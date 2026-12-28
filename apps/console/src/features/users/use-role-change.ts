import { useState } from "react"
import type { Role } from "@moc/types/requests/assignee"
import { useFeedback } from "@moc/ui/components/feedback/feedback-provider"
import type { UserWithRole } from "@/data/fetch-users"
import { useAuth } from "@/lib/auth-context"
import { useWorkspace } from "@/lib/workspace-context"
import { mutateScheduledMessage } from "@/features/scheduled-messages/services/scheduled-message-service"
import { isRoleDemotion } from "./role-change"
import { getErrorMessage } from "@moc/utils/get-error-message"

type PendingRoleChange = { userId: string; roleId: string; roleName: string }
type RoleChangeOptions = { users: UserWithRole[]; roles: Role[]; changeRole: (userId: string, roleId: string) => Promise<void> }

/** Applies a role change; changing your own role to one with fewer permissions asks first. */
export function useRoleChange({ users, roles, changeRole }: RoleChangeOptions) {
  const { user } = useAuth()
  const { currentWorkspaceId } = useWorkspace()
  const { toast } = useFeedback()
  const [pending, setPending] = useState<PendingRoleChange | null>(null)

  async function applyRoleChange(userId: string, roleId: string): Promise<void> {
    try {
      await changeRole(userId, roleId)
      toast({ title: "Role updated", variant: "success" })
      if (currentWorkspaceId) {
        try { await mutateScheduledMessage(currentWorkspaceId, "commands.sync", {}) }
        catch { toast({ title: "Telegram command menus will refresh on the daily run", variant: "error" }) }
      }
    } catch (cause) {
      toast({ title: "Couldn't update role", description: getErrorMessage(cause, "Please try again."), variant: "error" })
    }
  }

  function requestRoleChange(userId: string, roleId: string): void {
    const next = roles.find(role => role.id === roleId)
    const current = users.find(member => member.id === userId)?.role ?? null
    if (userId === user?.id && next && isRoleDemotion(current, next)) setPending({ userId, roleId, roleName: next.name })
    else void applyRoleChange(userId, roleId)
  }

  function confirmRoleChange(): void {
    if (!pending) return
    setPending(null)
    void applyRoleChange(pending.userId, pending.roleId)
  }

  function changeConfirmOpen(open: boolean): void {
    if (!open) setPending(null)
  }

  return { state: { pending }, actions: { requestRoleChange, confirmRoleChange, changeConfirmOpen } }
}
