import { useCallback, useRef, useState } from 'react'
import { fetchNotificationRoutes } from '@/data/notification-routes'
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
import { countActiveGroupRoutes, disableGroupDescription } from './telegram-group-routes'

type PendingGroups = { scope: string; chatIds: string[] }
type DisableTarget = { chatId: string; title: string; description: string }

const EMPTY_CHAT_IDS: string[] = []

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
  const [pending, setPending] = useState<PendingGroups | null>(null)
  const pendingChatIds = pending?.scope === scopeKey ? pending.chatIds : EMPTY_CHAT_IDS
  const [connectTarget, setConnectTarget] = useState<ConnectEventsTarget | null>(null)
  const [disableTarget, setDisableTarget] = useState<DisableTarget | null>(null)
  const groupTasks = useRef(new Map<string, AbortController>())
  const checkingChatIds = useRef(new Set<string>())

  const reloadGroups = useCallback(() => loadGroupsResource(true), [loadGroupsResource])

  const loadMembers = useCallback(() => retryUsers(), [retryUsers])

  const setGroupPending = useCallback((chatId: string, isPending: boolean) => {
    setPending(current => {
      const ids = current?.scope === scopeKey ? current.chatIds.filter(id => id !== chatId) : []
      const next = isPending ? [...ids, chatId] : ids
      return next.length > 0 ? { scope: scopeKey, chatIds: next } : null
    })
  }, [scopeKey])

  const applyGroupActive = useCallback(async (chatId: string, active: boolean) => {
    const running = groupTasks.current.get(chatId)
    if (!cacheScope || (running && !running.signal.aborted)) return
    const task = start()
    if (task.signal.aborted) return
    const scope = cacheScope
    groupTasks.current.set(chatId, task)
    setGroupPending(chatId, true)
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
      if (groupTasks.current.get(chatId) === task) {
        groupTasks.current.delete(chatId)
        if (!task.signal.aborted) setGroupPending(chatId, false)
      }
    }
  }, [cacheScope, finish, setGroupPending, start, toast, updateGroupsResource])

  /** Enabling applies at once; disabling a group with active routes asks first. */
  const toggleGroup = useCallback(async (chatId: string, active: boolean) => {
    if (active || !cacheScope) { await applyGroupActive(chatId, active); return }
    const running = groupTasks.current.get(chatId)
    if ((running && !running.signal.aborted) || checkingChatIds.current.has(chatId)) return
    const scope = cacheScope
    checkingChatIds.current.add(chatId)
    setGroupPending(chatId, true)
    let routeCount: number | null = null
    try { routeCount = countActiveGroupRoutes(await fetchNotificationRoutes(scope.workspaceId), chatId) }
    catch { routeCount = null }
    finally {
      checkingChatIds.current.delete(chatId)
      setGroupPending(chatId, false)
    }
    if (!isCurrentWorkspaceCacheScope(scope)) return
    if (routeCount === 0) { await applyGroupActive(chatId, false); return }
    const title = groupResource.data.find(group => group.chatId === chatId)?.title || 'this group'
    setDisableTarget({ chatId, title, description: disableGroupDescription(routeCount) })
  }, [applyGroupActive, cacheScope, groupResource.data, setGroupPending])

  const confirmDisable = useCallback(() => {
    if (!disableTarget) return
    setDisableTarget(null)
    void applyGroupActive(disableTarget.chatId, false)
  }, [applyGroupActive, disableTarget])

  const changeDisableOpen = useCallback((open: boolean) => {
    if (!open) setDisableTarget(null)
  }, [])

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
      pendingChatIds,
      disableTarget,
      connectTarget,
      destinationReviews: destinationReviews.state,
    },
    actions: { closeConnect, loadGroups: reloadGroups, loadMembers, openGroupConnect, openMemberConnect, toggleGroup, confirmDisable, changeDisableOpen, destinationReviews: destinationReviews.actions },
    meta: {
      canManage: role?.can_manage_roles === true,
      destinationReviews: destinationReviews.meta,
    },
  }
}
