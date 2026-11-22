import * as React from "react"
import { afterEach, beforeEach, expect, test, vi } from "vitest"
import { HookRuntime, createMockReactModule } from "../../../../broadcast/src/features/test-hook-runtime"

const toast = vi.fn()
const invite = vi.fn()
const revokeInvitation = vi.fn()
const changeRole = vi.fn()
const admin = { id: "admin", name: "Admin", can_read: true, can_create: true, can_update: true, can_delete: true, can_manage_roles: true }
const viewer = { id: "viewer", name: "Viewer", can_read: true, can_create: false, can_update: false, can_delete: false, can_manage_roles: false }
const people = [{ id: "me", role: admin }, { id: "other", role: admin }]
let invitations: Array<{ id: string; email: string; createdAt: string; expiresAt: string; role: { id: string; name: string } | null }> = []
vi.doMock("react", () => ({ ...React, ...createMockReactModule() }))
vi.doMock("../../../../../../apps/console/src/features/users/users-provider", () => ({
  useUsers: () => ({
    state: { users: people, invitations, roles: [admin, viewer], isLoading: false, isInitialLoading: false, error: null },
    actions: { loadUsers: vi.fn(), retryUsers: vi.fn(), changeRole, invite, resendInvitation: vi.fn(), revokeInvitation },
  }),
}))
vi.doMock("../../../../../../apps/console/src/lib/workspace-context", () => ({ useWorkspace: () => ({ role: { can_manage_roles: true }, currentWorkspaceId: "workspace-a" }) }))
vi.doMock("../../../../../../apps/console/src/lib/auth-context", () => ({ useAuth: () => ({ user: { id: "me" } }) }))
vi.doMock("@moc/ui/components/feedback/feedback-provider", () => ({ useFeedback: () => ({ toast }) }))
vi.doMock("../../../../../../apps/console/src/hooks/use-query-text", () => ({ useQueryText: () => ["", vi.fn()] }))
vi.doMock("../../../../../../apps/console/src/features/scheduled-messages/services/scheduled-message-service", () => ({ mutateScheduledMessage: vi.fn() }))

const { useMembersScreen } = await import("../../../../../../apps/console/src/features/users/use-members-screen")

beforeEach(() => {
  invitations = []
  toast.mockReset()
  revokeInvitation.mockReset().mockResolvedValue(undefined)
  changeRole.mockReset().mockResolvedValue(undefined)
  invite.mockReset().mockResolvedValue({ invitation: { id: "invite-1", email: "person@example.com", createdAt: "2026-10-24T00:00:00Z", expiresAt: "2026-10-31T00:00:00Z" }, emailSent: true })
})

afterEach(() => vi.restoreAllMocks())

test("creates an invitation using a trimmed lowercase email and reports successful delivery", async () => {
  const runtime = new HookRuntime(useMembersScreen)
  let result = runtime.render()
  result.actions.changeEmail({ target: { value: "  Person@Example.COM " } } as React.ChangeEvent<HTMLInputElement>)
  result = runtime.rerender()
  const preventDefault = vi.fn()
  await result.actions.submitInvitation({ preventDefault } as unknown as React.FormEvent<HTMLFormElement>)

  expect(preventDefault).toHaveBeenCalledOnce()
  expect(invite).toHaveBeenCalledWith("person@example.com", "viewer")
  expect(toast).toHaveBeenCalledWith({ title: "Invitation sent", variant: "success" })
  expect(runtime.rerender().state.email).toBe("")
  runtime.unmount()
})

test("defaults the invitation role to the least privileged role and sends a chosen role once", async () => {
  const runtime = new HookRuntime(useMembersScreen)
  expect(runtime.render().state.inviteRoleId).toBe("viewer")
  runtime.rerender().actions.changeInviteRole("admin")
  expect(runtime.rerender().state.inviteRoleId).toBe("admin")
  runtime.rerender().actions.changeEmail({ target: { value: "person@example.com" } } as React.ChangeEvent<HTMLInputElement>)
  await runtime.rerender().actions.submitInvitation({ preventDefault: vi.fn() } as unknown as React.FormEvent<HTMLFormElement>)

  expect(invite).toHaveBeenCalledExactlyOnceWith("person@example.com", "admin")
  expect(runtime.rerender().state.inviteRoleId).toBe("viewer")
  runtime.unmount()
})

test("keeps the chosen role when an invitation fails so it can be retried", async () => {
  invite.mockRejectedValueOnce(new Error("Network down"))
  const runtime = new HookRuntime(useMembersScreen)
  runtime.render().actions.changeInviteRole("admin")
  runtime.rerender().actions.changeEmail({ target: { value: "person@example.com" } } as React.ChangeEvent<HTMLInputElement>)
  await runtime.rerender().actions.submitInvitation({ preventDefault: vi.fn() } as unknown as React.FormEvent<HTMLFormElement>)

  expect(runtime.rerender().state).toMatchObject({ inviteRoleId: "admin", email: "person@example.com" })
  runtime.unmount()
})

test("lists the role each pending invitation will receive", () => {
  invitations = [{ id: "invite-1", email: "a@example.com", createdAt: "2026-10-24T00:00:00Z", expiresAt: "2099-10-31T00:00:00Z", role: { id: "admin", name: "Admin" } }, { id: "invite-2", email: "b@example.com", createdAt: "2026-10-24T00:00:00Z", expiresAt: "2099-10-31T00:00:00Z", role: null }]
  const runtime = new HookRuntime(useMembersScreen)
  expect(runtime.render().meta.invitations.map(row => row.roleName)).toEqual(["Admin", undefined])
  runtime.unmount()
})

test("reports when an invitation is saved but email delivery fails", async () => {
  invite.mockResolvedValueOnce({ invitation: { id: "invite-1", email: "person@example.com", createdAt: "2026-10-24T00:00:00Z", expiresAt: "2026-10-31T00:00:00Z" }, emailSent: false })
  const runtime = new HookRuntime(useMembersScreen)
  let result = runtime.render()
  result.actions.changeEmail({ target: { value: "person@example.com" } } as React.ChangeEvent<HTMLInputElement>)
  result = runtime.rerender()
  await result.actions.submitInvitation({ preventDefault: vi.fn() } as unknown as React.FormEvent<HTMLFormElement>)

  expect(runtime.rerender().state.invitationError).toEqual({ title: "Could not send invitation", description: "The invitation is active. Use Resend below to try email delivery again." })
  expect(toast).not.toHaveBeenCalled()
  runtime.unmount()
})

test("labels expired invitations as expired instead of as upcoming expiries", () => {
  invitations = [{ id: "invite-old", email: "old@example.com", createdAt: "1999-01-01T00:00:00Z", expiresAt: "2000-01-01T00:00:00Z", role: null }]
  const runtime = new HookRuntime(useMembersScreen)
  const result = runtime.render()
  expect(result.meta.invitations[0]?.formattedExpiry).toContain("Expired")
  runtime.unmount()
})


test("pending invitation email is locked even through stale programmatic handlers", async () => {
  let release: (value: { emailSent: boolean }) => void = () => undefined
  invite.mockImplementationOnce(() => new Promise(resolve => { release = resolve }))
  const runtime = new HookRuntime(useMembersScreen)
  runtime.render()
  runtime.rerender().actions.changeEmail({ target: { value: "first@example.test" } } as React.ChangeEvent<HTMLInputElement>)
  const actions = runtime.rerender().actions
  const pending = actions.submitInvitation({ preventDefault: vi.fn() } as unknown as React.FormEvent<HTMLFormElement>)
  actions.changeEmail({ target: { value: "rejected@example.test" } } as React.ChangeEvent<HTMLInputElement>)
  expect(runtime.rerender().state).toMatchObject({ email: "first@example.test", isBusy: true })
  release({ emailSent: true })
  await pending
  expect(invite).toHaveBeenCalledExactlyOnceWith("first@example.test", "viewer")
  runtime.unmount()
})

test("revoking an invitation asks first and only revokes once confirmed", async () => {
  invitations = [{ id: "invite-1", email: "person@example.com", createdAt: "2026-10-24T00:00:00Z", expiresAt: "2099-10-31T00:00:00Z", role: { id: "viewer", name: "Viewer" } }]
  const runtime = new HookRuntime(useMembersScreen)
  runtime.render().meta.invitations[0].onRevoke()
  expect(revokeInvitation).not.toHaveBeenCalled()
  expect(runtime.rerender().state.revokeTarget).toEqual({ id: "invite-1", email: "person@example.com" })
  runtime.rerender().actions.changeRevokeOpen(false)
  expect(runtime.rerender().state.revokeTarget).toBeNull()
  runtime.rerender().meta.invitations[0].onRevoke()
  runtime.rerender().actions.confirmRevoke()
  await vi.waitFor(() => expect(revokeInvitation).toHaveBeenCalledExactlyOnceWith("invite-1"))
  expect(runtime.rerender().state.revokeTarget).toBeNull()
  runtime.unmount()
})

test("demoting your own role asks first; other changes apply at once", async () => {
  const runtime = new HookRuntime(useMembersScreen)
  runtime.render().actions.updateRole("other", "viewer")
  await vi.waitFor(() => expect(changeRole).toHaveBeenCalledWith("other", "viewer"))
  changeRole.mockClear()
  runtime.rerender().actions.updateRole("me", "viewer")
  expect(changeRole).not.toHaveBeenCalled()
  expect(runtime.rerender().state.pendingRoleChange).toEqual({ userId: "me", roleId: "viewer", roleName: "Viewer" })
  runtime.rerender().actions.changeRoleConfirmOpen(false)
  expect(runtime.rerender().state.pendingRoleChange).toBeNull()
  expect(changeRole).not.toHaveBeenCalled()
  runtime.rerender().actions.updateRole("me", "viewer")
  runtime.rerender().actions.confirmRoleChange()
  await vi.waitFor(() => expect(changeRole).toHaveBeenCalledExactlyOnceWith("me", "viewer"))
  runtime.unmount()
})

test("promoting yourself or keeping the same permissions needs no confirmation", async () => {
  const runtime = new HookRuntime(useMembersScreen)
  runtime.render().actions.updateRole("me", "admin")
  expect(runtime.rerender().state.pendingRoleChange).toBeNull()
  await vi.waitFor(() => expect(changeRole).toHaveBeenCalledWith("me", "admin"))
  runtime.unmount()
})
