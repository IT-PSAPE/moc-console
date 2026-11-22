import { useCallback, useRef, useState } from 'react'
import { useInfiniteQuery, useQueryClient, type InfiniteData } from '@tanstack/react-query'
import { NOTIFICATION_EVENTS } from '@moc/notifications'
import type { NotificationDestinationReviewItem, NotificationDestinationReviewPage } from '@moc/sdk/notification-settings'
import { sameNotifyDestination, type NotifyDestination } from '@moc/types/streams/notify-destination'
import { fetchNotificationDestinationReviews, resumeNotificationDestinationReview } from '@/data/notification-destination-reviews'
import { isCurrentWorkspaceCacheScope } from '@/data/workspace-cache-scope'
import { invalidateWorkspaceScope } from '@/data/workspace-entity-cache'
import { workspaceResourceKey } from '@/data/workspace-resource-cache'
import { useTaskLifetime } from '@/hooks/use-task-lifetime'
import { useWorkspaceCacheScope } from '@/hooks/use-workspace-cache-lifecycle'
import { consoleQueryPolicy, inlineErrorQueryMeta } from '@/lib/console-query-policy'
import { useWorkspace } from '@/lib/workspace-context'
import type { TelegramGroup } from '@/data/fetch-telegram-groups'

const resource = 'notification-destination-reviews'
type ReviewDraft = { destinations: NotifyDestination[]; error: string | null; pending: boolean }
type ReviewDrafts = { scope: string; rows: Record<string, ReviewDraft> }
export type NotificationDestinationReviewRow = NotificationDestinationReviewItem & ReviewDraft & { eventLabel: string; resumeDisabled: boolean }

export function useNotificationDestinationReviews(groups: TelegramGroup[]) {
  const { currentWorkspaceId, role } = useWorkspace()
  const client = useQueryClient()
  const canManage = role?.can_manage_roles === true
  const scope = useWorkspaceCacheScope(currentWorkspaceId)
  const scopeKey = `${currentWorkspaceId}:${scope?.session}:${scope?.revision}:${canManage}`
  const { start, finish } = useTaskLifetime(scopeKey)
  const [drafts, setDrafts] = useState<ReviewDrafts>({ scope: scopeKey, rows: {} })
  const pending = useRef(new Set<string>())
  const ready = Boolean(scope) && canManage
  const query = useInfiniteQuery({
    ...consoleQueryPolicy(resource),
    meta: inlineErrorQueryMeta,
    queryKey: workspaceResourceKey(currentWorkspaceId, resource),
    queryFn: loadPage,
    initialPageParam: undefined as string | undefined,
    getNextPageParam: nextCursor,
    enabled: ready,
    retryOnMount: false,
  })
  const { refetch, fetchNextPage, hasNextPage, isFetching } = query

  function loadPage({ pageParam }: { pageParam: string | undefined }): Promise<NotificationDestinationReviewPage> {
    if (!scope || !canManage) throw new Error('Workspace administrator access is required')
    return fetchNotificationDestinationReviews(scope.workspaceId, pageParam)
  }

  const retry = useCallback((): void => { if (ready) void refetch() }, [ready, refetch])
  const loadMore = useCallback((): void => { if (ready && hasNextPage && !isFetching) void fetchNextPage() }, [fetchNextPage, hasNextPage, isFetching, ready])

  const changeDestinations = useCallback((id: string, destinations: NotifyDestination[]): void => {
    if (!ready || pending.current.has(`${scopeKey}:${id}`)) return
    setDrafts(current => ({ scope: scopeKey, rows: { ...(current.scope === scopeKey ? current.rows : {}), [id]: { destinations, error: null, pending: false } } }))
  }, [ready, scopeKey])

  const resume = useCallback(async (id: string): Promise<void> => {
    const item = query.data?.pages.flatMap(page => page.items).find(row => row.id === id)
    const draft = drafts.scope === scopeKey ? drafts.rows[id] : undefined
    const destination = draft?.destinations.length === 1 ? draft.destinations[0] : undefined
    const pendingKey = `${scopeKey}:${id}`
    if (!scope || !ready || !item?.canResume || !destination || !validDestination(destination, groups) || pending.current.has(pendingKey)) return
    const task = start()
    if (task.signal.aborted || !isCurrentWorkspaceCacheScope(scope)) return
    pending.current.add(pendingKey)
    setDrafts(current => ({ scope: scopeKey, rows: { ...(current.scope === scopeKey ? current.rows : {}), [id]: { destinations: [destination], pending: true, error: null } } }))
    try {
      await resumeNotificationDestinationReview(scope.workspaceId, id, destination)
      if (isCurrentWorkspaceCacheScope(scope)) {
        const key = workspaceResourceKey(scope.workspaceId, resource)
        await client.cancelQueries({ queryKey: key, exact: true })
        if (isCurrentWorkspaceCacheScope(scope)) {
          client.setQueryData<InfiniteData<NotificationDestinationReviewPage>>(key, current => current && ({ ...current, pages: current.pages.map(page => ({ ...page, items: page.items.filter(row => row.id !== id) })) }))
          invalidateWorkspaceScope(scope, resource)
        }
      }
    } catch (error) {
      if (task.signal.aborted) invalidateWorkspaceScope(scope, resource)
      if (!task.signal.aborted && isCurrentWorkspaceCacheScope(scope)) {
        setDrafts(current => current.scope !== scopeKey ? current : ({ ...current, rows: { ...current.rows, [id]: { destinations: [destination], pending: false, error: error instanceof Error ? error.message : 'Could not resume notification' } } }))
      }
    } finally {
      pending.current.delete(pendingKey)
      finish(task)
      if (!task.signal.aborted && isCurrentWorkspaceCacheScope(scope)) {
        setDrafts(current => current.scope !== scopeKey || !current.rows[id] ? current : ({ ...current, rows: { ...current.rows, [id]: { ...current.rows[id], pending: false } } }))
      }
    }
  }, [client, drafts, finish, groups, query.data, ready, scope, scopeKey, start])

  const rows: NotificationDestinationReviewRow[] = []
  const seen = new Set<string>()
  if (ready) for (const page of query.data?.pages ?? []) for (const item of page.items) {
    if (seen.has(item.id)) continue
    seen.add(item.id)
    const draft = drafts.scope === scopeKey ? drafts.rows[item.id] : undefined
    const destinations = draft?.destinations ?? []
    rows.push({ ...item, destinations, error: draft?.error ?? null, pending: draft?.pending ?? false,
      eventLabel: NOTIFICATION_EVENTS.find(event => event.key === item.eventType)?.label ?? 'Notification',
      resumeDisabled: !item.canResume || draft?.pending === true || destinations.length !== 1 || !validDestination(destinations[0], groups),
    })
  }
  return {
    state: { rows, error: ready && query.error ? query.error.message : null, isLoading: query.isFetching, isLoadingMore: query.isFetchingNextPage },
    actions: { retry, loadMore, changeDestinations, resume },
    meta: { hasMore: ready && query.hasNextPage, visible: ready && (rows.length > 0 || query.hasNextPage || query.error !== null) },
  }
}

function nextCursor(page: NotificationDestinationReviewPage): string | undefined { return page.nextCursor ?? undefined }
function validDestination(destination: NotifyDestination, groups: TelegramGroup[]): boolean {
  return groups.some(group => group.active && !group.removedAt && group.chatId === destination.groupChatId && group.topics.some(topic => !topic.closed && sameNotifyDestination(destination, { groupChatId: group.chatId, threadId: topic.threadId })))
}
