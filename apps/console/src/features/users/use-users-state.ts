import { assignUserRole, fetchAvailableRoles, fetchUsersWithRoles, fetchWorkspaceInvitations, inviteWorkspaceEmail, resendWorkspaceInvitation, revokeWorkspaceInvitation, updateUserProfile } from "@/data/fetch-users"
import type { UserWithRole, WorkspaceInvitation } from "@/data/fetch-users"
import type { Role } from "@moc/types/requests/assignee"
import { useWorkspace } from "@/lib/workspace-context"
import { useWorkspaceResource } from "@/hooks/use-workspace-resource"
import { useCallback, useMemo } from "react"
import { useMemberTypes } from "./use-member-types"
import { isCurrentWorkspaceCacheScope } from '@/data/workspace-cache-scope'
import { loadWorkspaceResource } from '@/data/workspace-resource-cache'
import { queueWorkspaceMutation } from '@/data/workspace-mutation-queue'

type UsersSnapshot = { users: UserWithRole[]; invitations: WorkspaceInvitation[]; roles: Role[] }
const emptyUsers: UsersSnapshot = { users: [], invitations: [], roles: [] }
type InvitationResult = { invitation: WorkspaceInvitation; emailSent: boolean }

export type UsersContextValue = {
  state: {
    users: UserWithRole[]
    invitations: WorkspaceInvitation[]
    roles: Role[]
    isLoading: boolean
    isInitialLoading: boolean
    error: Error | null
    memberTypes: ReturnType<typeof useMemberTypes>["state"]
  }
  actions: {
    loadUsers: () => Promise<void>
    retryUsers: () => Promise<void>
    updateProfile: (userId: string, fields: { name?: string; surname?: string }) => Promise<void>
    changeRole: (userId: string, roleId: string) => Promise<void>
    invite: (email: string, roleId?: string) => Promise<InvitationResult>
    resendInvitation: (invitationId: string) => Promise<InvitationResult>
    revokeInvitation: (invitationId: string) => Promise<void>
    memberTypes: ReturnType<typeof useMemberTypes>["actions"]
  }
  meta: { memberTypes: ReturnType<typeof useMemberTypes>["meta"] }
}

export function useUsersState(): UsersContextValue {
  const { currentWorkspaceId, refresh, role } = useWorkspace()
  const canManage = role?.can_manage_roles === true
  const fetcher = useCallback(async (workspaceId: string): Promise<UsersSnapshot> => {
    const [users, invitations, roles] = await Promise.all([
      fetchUsersWithRoles(workspaceId),
      canManage ? fetchWorkspaceInvitations(workspaceId) : Promise.resolve([] as WorkspaceInvitation[]),
      fetchAvailableRoles(),
    ])
    return { users, invitations, roles }
  }, [canManage])
  const resourceId = `users:${canManage ? "managed" : "member"}`
  const resource = useWorkspaceResource({ emptyValue: emptyUsers, fetcher, resource: resourceId, workspaceId: currentWorkspaceId })
  const { data, isLoading, isInitialLoading, error, load, cacheScope, invalidate } = resource
  const refreshUsers = useCallback(async (): Promise<void> => {
    if (!cacheScope || !isCurrentWorkspaceCacheScope(cacheScope)) return
    invalidate()
    await loadWorkspaceResource(cacheScope.workspaceId, resourceId, fetcher, true).catch(() => undefined)
  }, [cacheScope, fetcher, invalidate, resourceId])
  const memberTypes = useMemberTypes(refreshUsers)
  const loadUsers = useCallback(() => load(), [load])
  const retryUsers = useCallback(() => load(true), [load])

  const mutate = useCallback(async <T,>(key: string, operation: (workspaceId: string) => Promise<T>): Promise<T> => {
    if (!cacheScope) throw new Error('No workspace selected')
    return queueWorkspaceMutation(cacheScope, key, async () => {
      const result = await operation(cacheScope.workspaceId)
      await refreshUsers()
      return result
    })
  }, [cacheScope, refreshUsers])

  const updateProfile = useCallback(async (userId: string, fields: { name?: string; surname?: string }): Promise<void> => {
    await mutate(`profile:${userId}`, () => updateUserProfile(userId, fields))
  }, [mutate])

  const changeRole = useCallback(async (userId: string, roleId: string) => {
    await mutate(`role:${userId}`, async workspaceId => {
      await assignUserRole(workspaceId, userId, roleId)
      if (cacheScope && isCurrentWorkspaceCacheScope(cacheScope)) await refresh()
    })
  }, [cacheScope, mutate, refresh])

  const invite = useCallback(async (email: string, roleId?: string) => {
    return mutate(`invitation:${email}`, workspaceId => inviteWorkspaceEmail(workspaceId, email, roleId))
  }, [mutate])

  const resendInvitation = useCallback(async (invitationId: string) => {
    return mutate(`invitation:${invitationId}`, workspaceId => resendWorkspaceInvitation(workspaceId, invitationId))
  }, [mutate])

  const revokeInvitation = useCallback(async (invitationId: string) => {
    await mutate(`invitation:${invitationId}`, workspaceId => revokeWorkspaceInvitation(workspaceId, invitationId))
  }, [mutate])

  return useMemo(() => ({
    state: { users: data.users, invitations: data.invitations, roles: data.roles, isLoading, isInitialLoading, error, memberTypes: memberTypes.state },
    actions: { loadUsers, retryUsers, updateProfile, changeRole, invite, resendInvitation, revokeInvitation, memberTypes: memberTypes.actions },
    meta: { memberTypes: memberTypes.meta },
  }), [data, isLoading, isInitialLoading, error, memberTypes, loadUsers, retryUsers, updateProfile, changeRole, invite, resendInvitation, revokeInvitation])
}
