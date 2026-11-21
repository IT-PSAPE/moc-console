import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from "react"
import type { UserWithRole, WorkspaceInvitation } from "@/data/fetch-users"
import { useUsers } from "@/features/users/users-provider"
import { useWorkspace } from "@/lib/workspace-context"
import { useFeedback } from "@moc/ui/components/feedback/feedback-provider"
import { useSaveFeedback } from "@/hooks/use-save-feedback"
import { useTaskLifetime } from "@/hooks/use-task-lifetime"
import { useQueryText } from "@/hooks/use-query-text"
import { mutateScheduledMessage } from "@/features/scheduled-messages/services/scheduled-message-service"

type InvitationRow = WorkspaceInvitation & { formattedExpiry: string; busyAction: "resend" | "revoke" | null; disabled: boolean; error: { title: string; description: string } | null; onResend: () => void; onRevoke: () => void }

function formatExpiry(expiresAt: string): string {
  const date = new Date(expiresAt)
  if (Number.isNaN(date.getTime())) return "Expiry unavailable"
  const label = date.getTime() < Date.now() ? "Expired" : "Expires"
  return `${label} ${new Intl.DateTimeFormat(undefined, { dateStyle: "medium" }).format(date)}`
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
  const [isInviting, setIsInviting] = useState(false)
  const [workingInvitation, setWorkingInvitation] = useState<{ id: string; action: "resend" | "revoke" } | null>(null)
  const pending = useRef<AbortController | null>(null)
  const tasks = useTaskLifetime(`${currentWorkspaceId}`)
  const [invitationTarget, setInvitationTarget] = useState<string | null>(null)
  const inviteFeedback = useSaveFeedback({ save: persistInvitation, discard: clearInvitation, scope: `${currentWorkspaceId}`, errorTitle: "Could not send invitation", errorMessage: "Please try again." })
  const rowFeedback = useSaveFeedback({ save: persistInvitationAction, discard: clearInvitationAction, scope: `${currentWorkspaceId}`, errorTitle: "Could not update invitation", errorMessage: "Please try again." })
  useEffect(() => { pending.current = null; setIsInviting(false); setWorkingInvitation(null); setEmail("") }, [currentWorkspaceId])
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

  useEffect(() => {
    void loadUsers()
  }, [currentWorkspaceId, loadUsers])

  async function retryLoad(): Promise<void> {
    await retryUsers()
  }

  function clearInvitation(): void { setEmail("") }
  function clearInvitationAction(): void { setInvitationTarget(null) }
  async function persistInvitation(normalizedEmail: string, signal: AbortSignal): Promise<void> {
    const result = await createInvitation(normalizedEmail)
    signal.throwIfAborted()
    if (!result.emailSent) throw new Error("The invitation is active. Use Resend below to try email delivery again.")
    setEmail("")
    toast({ title: "Invitation sent", variant: "success" })
  }
  async function persistInvitationAction(id: string, action: "resend" | "revoke", signal: AbortSignal): Promise<void> {
    if (action === "resend") {
      const result = await resendInvitation(id)
      signal.throwIfAborted()
      if (!result.emailSent) throw new Error("The invitation is active, but email could not be delivered. Try again later.")
    } else { await revokeInvitation(id); signal.throwIfAborted() }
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
    try { await inviteFeedback.actions.save(normalizedEmail, controller.signal) }
    finally { finishInvitation(controller) }
  }

  async function updateRole(userId: string, roleId: string): Promise<void> {
    try {
      await changeRole(userId, roleId)
      toast({ title: "Role updated", variant: "success" })
      if (currentWorkspaceId) {
        try { await mutateScheduledMessage(currentWorkspaceId, "commands.sync", {}) }
        catch { toast({ title: "Telegram command menus will refresh on the daily run", variant: "error" }) }
      }
    } catch (cause) {
      toast({ title: "Could not update role", description: cause instanceof Error ? cause.message : "Please try again.", variant: "error" })
    }
  }

  async function changeInvitation(id: string, action: "resend" | "revoke"): Promise<void> {
    const controller = startInvitation()
    if (!controller) return
    setInvitationTarget(id)
    setWorkingInvitation({ id, action })
    try { await rowFeedback.actions.save(id, action, controller.signal) }
    finally { finishInvitation(controller) }
  }

  const invitationRows: InvitationRow[] = invitations.map((invitation) => ({
    ...invitation,
    formattedExpiry: formatExpiry(invitation.expiresAt),
    busyAction: workingInvitation?.id === invitation.id ? workingInvitation.action : null,
    disabled: workingInvitation !== null || isInviting,
    error: invitationTarget === invitation.id ? rowFeedback.state.error : null,
    onResend: () => { void changeInvitation(invitation.id, "resend") },
    onRevoke: () => { void changeInvitation(invitation.id, "revoke") },
  }))

  return {
    actions: { changeSearch, changeEmail, retryLoad, submitInvitation, updateRole: (userId: string, roleId: string) => { void updateRole(userId, roleId) } },
    state: { search, email, isInviting, isBusy: isInviting || workingInvitation !== null, invitationError: inviteFeedback.state.error, loadError: error },
    meta: { isFiltered: normalizedSearch.length > 0, users: visibleUsers, totalUsers: users.length, roles, invitations: invitationRows, isLoading, canManage, isInitialLoading: isInitialLoading && !error },
  }
}
