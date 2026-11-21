import { useWorkspaceCacheLifecycle } from '@/hooks/use-workspace-cache-lifecycle'
import { useCallback, useRef, useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import type { OverviewItemKind, UserPreferences } from '@moc/sdk/users'
import { fetchUserPreferences, saveUserPreferences } from '@/data/user-preferences'
import { useAuth } from '@/lib/auth-context'
import { useFeedback } from '@moc/ui/components/feedback/feedback-provider'
import { defaultOverviewItemKinds, equalOverviewItemKinds, normalizeOverviewItemKinds, overviewItemOptions } from './overview-item-options'
import { calendarViewOptions } from './calendar-view-options'
import { consoleQueryPolicy } from '@/lib/console-query-policy'
import { captureWorkspaceCacheScope, isCurrentWorkspaceCacheScope } from '@/data/workspace-cache-scope'
import { queueWorkspaceMutation } from '@/data/workspace-mutation-queue'
import { useTaskLifetime } from '@/hooks/use-task-lifetime'

export function useUserPreferencesState() {
  const { user } = useAuth()
  const { generation } = useWorkspaceCacheLifecycle()
  const queryClient = useQueryClient()
  const scopeKey = `${user?.id}:${generation}`
  const tasks = useTaskLifetime(scopeKey)
  const { toast } = useFeedback()
  const [pendingScope, setPendingScope] = useState<string | null>(null)
  const isSaving = pendingScope === scopeKey
  const busy = useRef<AbortController | null>(null)
  const [overviewDraft, setOverviewDraft] = useState<{ userId: string; kinds: OverviewItemKind[] } | null>(null)
  const queryKey = ['user', user?.id ?? null, 'preferences'] as const
  const query = useQuery({ ...consoleQueryPolicy('preferences'), queryKey, queryFn: fetchUserPreferences, enabled: Boolean(user?.id) })
  const refetch = query.refetch
  const defaultCalendarView = query.data?.defaultCalendarView ?? 'week'
  const overviewItemKinds = query.data?.overviewItemKinds ?? defaultOverviewItemKinds
  const draftOverviewItemKinds = overviewDraft && overviewDraft.userId === user?.id ? overviewDraft.kinds : overviewItemKinds
  const hasOverviewChanges = !equalOverviewItemKinds(draftOverviewItemKinds, overviewItemKinds)

  const retry = useCallback(() => refetch(), [refetch])

  async function savePreferences(patch: Partial<UserPreferences>): Promise<boolean> {
    if (!user?.id || (busy.current && !busy.current.signal.aborted) || !query.data) return false
    const scope = captureWorkspaceCacheScope(`user:${user.id}`)
    const task = tasks.start()
    if (task.signal.aborted) return false
    busy.current = task
    setPendingScope(scopeKey)
    try {
      await queueWorkspaceMutation(scope, 'preferences', async () => {
        await saveUserPreferences(patch)
        if (!isCurrentWorkspaceCacheScope(scope)) return
        await queryClient.invalidateQueries({ queryKey, exact: true, refetchType: 'none' })
        await queryClient.fetchQuery({ ...consoleQueryPolicy('preferences'), queryKey, queryFn: fetchUserPreferences, staleTime: 0 })
      })
      if (task.signal.aborted || !isCurrentWorkspaceCacheScope(scope)) return false
      toast({ title: 'Preference saved', variant: 'success' })
      return true
    } catch (cause) {
      if (!task.signal.aborted && isCurrentWorkspaceCacheScope(scope)) toast({ title: 'Could not save preference', description: cause instanceof Error ? cause.message : 'Please try again.', variant: 'error' })
      return false
    } finally {
      tasks.finish(task)
      if (busy.current === task) {
        busy.current = null
        if (!task.signal.aborted) setPendingScope(null)
      }
    }
  }

  async function changeDefaultCalendarView(value: string | null): Promise<void> {
    const view = calendarViewOptions.find(option => option.value === value)?.value
    if (view && view !== defaultCalendarView) await savePreferences({ defaultCalendarView: view })
  }

  function changeOverviewItemKinds(values: string[]): void {
    if (user?.id && (!busy.current || busy.current.signal.aborted)) setOverviewDraft({ userId: user.id, kinds: normalizeOverviewItemKinds(values) })
  }

  async function saveOverviewItemKinds(): Promise<void> {
    if (hasOverviewChanges && await savePreferences({ overviewItemKinds: draftOverviewItemKinds })) setOverviewDraft(null)
  }

  return {
    state: { defaultCalendarView, overviewItemKinds, draftOverviewItemKinds, hasOverviewChanges, isLoading: query.isPending, isSaving, error: query.data === undefined ? query.error : null },
    actions: { changeDefaultCalendarView, changeOverviewItemKinds, saveOverviewItemKinds, retry },
    meta: { viewOptions: calendarViewOptions, overviewItemOptions },
  }
}
