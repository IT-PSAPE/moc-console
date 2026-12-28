import type { Role } from "@moc/types/requests/assignee"
import { formatDate } from "@moc/utils/date-format"
import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from "react"
import type { UserWithRole, WorkspaceInvitation } from "@/data/fetch-users"
import { useUsers } from "@/features/users/users-provider"
import { useWorkspace } from "@/lib/workspace-context"
import { useFeedback } from "@moc/ui/components/feedback/feedback-provider"
import { useSaveFeedback } from "@/hooks/use-save-feedback"
import { useTaskLifetime } from "@/hooks/use-task-lifetime"
import { useQueryText } from "@/hooks/use-query-text"
import { useRoleChange } from "./use-role-change"
import { leastPrivilegedRole } from "./role-change"
import { getErrorMessage } from "@moc/utils/get-error-message"

type InvitationRow = WorkspaceInvitation & { roleName: string | undefined; formattedExpiry: string; busyAction: "resend" | "revoke" | null; disabled: boolean; error: { title: string; description: string } | null; onResend: () => void; onRevoke: () => void }
type RevokeTarget = { id: string; email: string }

class InvitationDeliveryError extends Error {}

function toRoleItem(role: Role): { label: string; value: string } {
  return { label: role.name, value: role.id }
}

function formatExpiry(expiresAt: string): string {
  const date = new Date(expiresAt)
  if (Number.isNaN(date.getTime())) return "Expiry unavailable"
  const label = date.getTime() < Date.now() ? "Expired" : "Expires"
  return `${label} ${formatDate(date)}`
}

export function useMembersScreen() {
  const {
    state: { users, invitations, roles, isLoading, isInitialLoading, error },
    actions: { loadUsers, retryUsers, changeRole, invite: createInvitation, resendInvitation, revokeInvitation },
  } = useUsers()
  const { role, currentWorkspaceId } = useWorkspace()
  const canManage = role?.can_manage_roles === true
  const [search, setSearch] = useQueryText()
  const [email, setEmail] = useState("")
  const [chosenRoleId, setChosenRoleId] = useState<string | null>(null)
  const [isInviting, setIsInviting] = useState(false)
  const [workingInvitation, setWorkingInvitation] = useState<{ id: string; action: "resend" | "revoke" } | null>(null)
  const pending = useRef<AbortController | null>(null)
  const tasks = useTaskLifetime(`${currentWorkspaceId}`)
  const [invitationTarget, setInvitationTarget] = useState<string | null>(null)
  const [revokeTarget, setRevokeTarget] = useState<RevokeTarget | null>(null)
  const roleChange = useRoleChange({ users, roles, changeRole })
  const inviteFeedback = useSaveFeedback({ save: persistInvitation, discard: clearInvitation, scope: `${currentWorkspaceId}`, errorTitle: "Couldn't send invitation", errorMessage: "Please try again." })
  const rowFeedback = useSaveFeedback({ save: persistInvitationAction, discard: clearInvitationAction, scope: `${currentWorkspaceId}`, errorTitle: "Couldn't update invitation", errorMessage: "Please try again." })
  useEffect(() => { pending.current = null; setIsInviting(false); setWorkingInvitation(null); setEmail(""); setChosenRoleId(null) }, [currentWorkspaceId])
  const inviteRoleId = chosenRoleId ?? leastPrivilegedRole(roles)?.id ?? ""
  const normalizedSearch = search.trim().toLowerCase()
  const visibleUsers = users.filter(matchesSearch)
  const { toast } = useFeedback()

  function matchesSearch(user: UserWithRole): boolean {
    return `${user.name} ${user.surname} ${user.email} ${user.role?.name ?? ""}`.toLowerCase().includes(normalizedSearch)
  }

  function changeSearch(event: ChangeEvent<HTMLInputElement>): void {
    setSearch(event.target.value)
  }

  function changeEmail(event: ChangeEvent<HTMLInputElement>): void {
    if (!pending.current) setEmail(event.target.value)
  }

  function changeInviteRole(roleId: string): void {
    if (!pending.current) setChosenRoleId(roleId)
  }

  useEffect(() => {
    void loadUsers()
  }, [currentWorkspaceId, loadUsers])

  async function retryLoad(): Promise<void> {
    await retryUsers()
  }

  function clearInvitation(): void { setEmail(""); setChosenRoleId(null) }
  function clearInvitationAction(): void { setInvitationTarget(null) }
  async function persistInvitation(normalizedEmail: string, roleId: string, signal: AbortSignal): Promise<void> {
    let result: Awaited<ReturnType<typeof createInvitation>>
    try {
      result = await createInvitation(normalizedEmail, roleId || undefined)
    } catch (error) {
      if (!signal.aborted) toast({ title: "Couldn't send invitation", description: getErrorMessage(error, "Please try again."), variant: "error" })
      throw error
    }
    signal.throwIfAborted()
    if (!result.emailSent) throw new InvitationDeliveryError("The invitation is active. Use Resend below to try email delivery again.")
    clearInvitation()
    toast({ title: "Invitation sent", variant: "success" })
  }
  async function persistInvitationAction(id: string, action: "resend" | "revoke", signal: AbortSignal): Promise<void> {
    try {
      if (action === "resend") {
        const result = await resendInvitation(id)
        signal.throwIfAborted()
        if (!result.emailSent) throw new InvitationDeliveryError("Invite email didn't send. Try Resend again later.")
      } else { await revokeInvitation(id); signal.throwIfAborted() }
    } catch (error) {
      if (!signal.aborted && !(error instanceof InvitationDeliveryError)) toast({ title: "Couldn't update invitation", description: getErrorMessage(error, "Please try again."), variant: "error" })
      throw error
    }
    toast({ title: action === "resend" ? "Invitation resent" : "Invitation revoked", variant: "success" })
  }
  function startInvitation(): AbortController | null {
    if (!canManage || pending.current) return null
    const controller = tasks.start()
    if (controller.signal.aborted) return null
    pending.current = controller
    return controller
  }
  function finishInvitation(controller: AbortController): void {
    tasks.finish(controller)
    if (pending.current === controller) {
      pending.current = null
      if (!controller.signal.aborted) { setIsInviting(false); setWorkingInvitation(null) }
    }
  }
  async function submitInvitation(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault()
    const normalizedEmail = email.trim().toLowerCase()
    if (!normalizedEmail) return
    const controller = startInvitation()
    if (!controller) return
    setIsInviting(true)
    try { await inviteFeedback.actions.save(normalizedEmail, inviteRoleId, controller.signal) }
    finally { finishInvitation(controller) }
  }

  async function changeInvitation(id: string, action: "resend" | "revoke"): Promise<void> {
    const controller = startInvitation()
    if (!controller) return
    setInvitationTarget(id)
    setWorkingInvitation({ id, action })
    try { await rowFeedback.actions.save(id, action, controller.signal) }
    finally { finishInvitation(controller) }
  }

  function confirmRevoke(): void {
    if (!revokeTarget) return
    const { id } = revokeTarget
    setRevokeTarget(null)
    void changeInvitation(id, "revoke")
  }

  function changeRevokeOpen(open: boolean): void {
    if (!open) setRevokeTarget(null)
  }

  const invitationRows: InvitationRow[] = invitations.map((invitation) => ({
    ...invitation,
    roleName: invitation.role?.name,
    formattedExpiry: formatExpiry(invitation.expiresAt),
    busyAction: workingInvitation?.id === invitation.id ? workingInvitation.action : null,
    disabled: workingInvitation !== null || isInviting,
    error: invitationTarget === invitation.id && rowFeedback.state.cause instanceof InvitationDeliveryError ? rowFeedback.state.error : null,
    onResend: () => { void changeInvitation(invitation.id, "resend") },
    onRevoke: () => { setRevokeTarget({ id: invitation.id, email: invitation.email }) },
  }))

  return {
    actions: { changeSearch, changeEmail, changeInviteRole, retryLoad, submitInvitation, updateRole: roleChange.actions.requestRoleChange, confirmRoleChange: roleChange.actions.confirmRoleChange, changeRoleConfirmOpen: roleChange.actions.changeConfirmOpen, confirmRevoke, changeRevokeOpen },
    state: { search, email, inviteRoleId, isInviting, pendingRoleChange: roleChange.state.pending, revokeTarget, isBusy: isInviting || workingInvitation !== null, invitationError: inviteFeedback.state.cause instanceof InvitationDeliveryError ? inviteFeedback.state.error : null, loadError: error },
    meta: { isFiltered: normalizedSearch.length > 0, users: visibleUsers, totalUsers: users.length, roles, roleItems: roles.map(toRoleItem), invitations: invitationRows, isLoading, canManage, isInitialLoading: isInitialLoading && !error },
  }
}
