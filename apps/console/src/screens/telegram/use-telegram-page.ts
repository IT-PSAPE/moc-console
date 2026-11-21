import { useCallback, useRef, useState } from 'react'
import { useFeedback } from '@moc/ui/components/feedback/feedback-provider'
import { fetchTelegramGroups, setTelegramGroupActive, type TelegramGroup } from '@/data/fetch-telegram-groups'
import { useWorkspaceResource } from '@/hooks/use-workspace-resource'
import type { UserWithRole } from '@/data/fetch-users'
import type { ConnectEventsTarget } from '@/features/notifications/connect-events-modal'
import { useUsers } from '@/features/users/users-provider'
import { useWorkspace } from '@/lib/workspace-context'
import { getWorkspaceResourceState } from '@/data/workspace-resource-cache'
import { isCurrentWorkspaceCacheScope } from '@/data/workspace-cache-scope'
import { invalidateWorkspaceScope } from '@/data/workspace-entity-cache'
import { queueWorkspaceMutation } from '@/data/workspace-mutation-queue'
import { useTaskLifetime } from '@/hooks/use-task-lifetime'
import { useNotificationDestinationReviews } from './use-notification-destination-reviews'

export function useTelegramPage() {
  const { toast } = useFeedback()
  const { currentWorkspaceId, role } = useWorkspace()
  const { state: usersState, actions: { retryUsers } } = useUsers()
  const groupResource = useWorkspaceResource({ emptyValue: [] as TelegramGroup[], fetcher: fetchTelegramGroups, resource: 'telegram-groups', workspaceId: currentWorkspaceId })
  const destinationReviews = useNotificationDestinationReviews(groupResource.data)
  const loadGroupsResource = groupResource.load
  const updateGroupsResource = groupResource.updateData
  const { cacheScope } = groupResource
  const scopeKey = `${currentWorkspaceId}:${cacheScope?.session}`
  const { start, finish } = useTaskLifetime(scopeKey)
  const [pending, setPending] = useState<{ scope: string; chatId: string } | null>(null)
  const pendingChatId = pending?.scope === scopeKey ? pending.chatId : null
  const [connectTarget, setConnectTarget] = useState<ConnectEventsTarget | null>(null)
  const pendingTask = useRef<AbortController | null>(null)

  const reloadGroups = useCallback(() => loadGroupsResource(true), [loadGroupsResource])

  const loadMembers = useCallback(() => retryUsers(), [retryUsers])

  const toggleGroup = useCallback(async (chatId: string, active: boolean) => {
    if (!cacheScope || (pendingTask.current && !pendingTask.current.signal.aborted)) return
    const task = start()
    if (task.signal.aborted) return
    const scope = cacheScope
    pendingTask.current = task
    setPending({ scope: scopeKey, chatId })
    try {
      await queueWorkspaceMutation(scope, `telegram-group:${chatId}`, async () => {
        const previous = getWorkspaceResourceState<TelegramGroup[]>(scope.workspaceId, 'telegram-groups').data?.find(group => group.chatId === chatId)?.active
        updateGroupsResource(current => current.map(group => group.chatId === chatId ? { ...group, active } : group))
        try { await setTelegramGroupActive(scope.workspaceId, chatId, active) }
        catch (error) {
          if (previous !== undefined) updateGroupsResource(current => current.map(group => group.chatId === chatId && group.active === active ? { ...group, active: previous } : group))
          throw error
        } finally { invalidateWorkspaceScope(scope, 'telegram-groups') }
      })
    } catch (error) {
      if (!task.signal.aborted && isCurrentWorkspaceCacheScope(scope)) {
        toast({ title: "Couldn't update group", description: error instanceof Error ? error.message : 'Unknown error', variant: 'error' })
      }
    } finally {
      finish(task)
      if (pendingTask.current === task) {
        pendingTask.current = null
        if (!task.signal.aborted) setPending(null)
      }
    }
  }, [cacheScope, finish, scopeKey, start, toast, updateGroupsResource])

  const openGroupConnect = useCallback((group: TelegramGroup, threadId: number | null, topicName: string | null) => {
    if (!currentWorkspaceId) return
    setConnectTarget({ kind: 'group', workspaceId: currentWorkspaceId, groupChatId: group.chatId, groupTitle: group.title || `(chat ${group.chatId})`, threadId, topicName })
  }, [currentWorkspaceId])

  const openMemberConnect = useCallback((user: UserWithRole) => {
    if (!currentWorkspaceId || !user.telegramChatId) return
    setConnectTarget({ kind: 'user', workspaceId: currentWorkspaceId, userId: user.id, userName: `${user.name} ${user.surname}`.trim() })
  }, [currentWorkspaceId])

  function closeConnect() {
    setConnectTarget(null)
  }

  const linkedUsers = usersState.users.filter((user) => Boolean(user.telegramChatId))
  const isInitialLoading = currentWorkspaceId !== null && (groupResource.isInitialLoading || usersState.isInitialLoading)

  return {
    state: {
      groups: groupResource.data,
      linkedUsers,
      isInitialLoading,
      groupsError: groupResource.error,
      membersError: usersState.error,
      pendingChatId,
      connectTarget,
      destinationReviews: destinationReviews.state,
    },
    actions: { closeConnect, loadGroups: reloadGroups, loadMembers, openGroupConnect, openMemberConnect, toggleGroup, destinationReviews: destinationReviews.actions },
    meta: {
      canManage: role?.can_manage_roles === true,
      destinationReviews: destinationReviews.meta,
    },
  }
}
