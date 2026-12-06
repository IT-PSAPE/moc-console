import { useWorkspaceCacheLifecycle } from '@/hooks/use-workspace-cache-lifecycle'
import { useCallback, useRef, useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import type { UserPreferences } from '@moc/sdk/users'
import { fetchUserPreferences, saveUserPreferences } from '@/data/user-preferences'
import { useAuth } from '@/lib/auth-context'
import { useSaveStatus } from '@/hooks/use-save-status'
import { defaultOverviewItemKinds, equalOverviewItemKinds, normalizeOverviewItemKinds, overviewItemOptions } from './overview-item-options'
import { calendarViewOptions } from './calendar-view-options'
import { consoleQueryPolicy } from '@/lib/console-query-policy'
import { captureWorkspaceCacheScope, isCurrentWorkspaceCacheScope } from '@/data/workspace-cache-scope'
import { queueWorkspaceMutation } from '@/data/workspace-mutation-queue'
import { useTaskLifetime } from '@/hooks/use-task-lifetime'

type PreferenceDraft = { userId: string; patch: Partial<UserPreferences> }
type PendingSaves = { scope: string; count: number }

function isSavedValue<Key extends keyof UserPreferences>(key: Key, draft: UserPreferences[Key], saved: UserPreferences[Key]): boolean {
  if (key === 'overviewItemKinds') return equalOverviewItemKinds(draft as UserPreferences['overviewItemKinds'], saved as UserPreferences['overviewItemKinds'])
  return draft === saved
}

/** Every preference change autosaves; unsaved values stay shown until a save confirms them. */
export function useUserPreferencesState() {
  const { user } = useAuth()
  const { generation } = useWorkspaceCacheLifecycle()
  const queryClient = useQueryClient()
  const scopeKey = `${user?.id}:${generation}`
  const tasks = useTaskLifetime(scopeKey)
  const [pending, setPending] = useState<PendingSaves>({ scope: scopeKey, count: 0 })
  const [saveError, setSaveError] = useState<Error | null>(null)
  const [draft, setDraft] = useState<PreferenceDraft | null>(null)
  const draftRef = useRef<PreferenceDraft | null>(null)
  const queryKey = ['user', user?.id ?? null, 'preferences'] as const
  const query = useQuery({ ...consoleQueryPolicy('preferences'), queryKey, queryFn: fetchUserPreferences, enabled: Boolean(user?.id) })
  const refetch = query.refetch
  const draftPatch = draft && draft.userId === user?.id ? draft.patch : null
  const defaultCalendarView = draftPatch?.defaultCalendarView ?? query.data?.defaultCalendarView ?? 'week'
  const overviewItemKinds = draftPatch?.overviewItemKinds ?? query.data?.overviewItemKinds ?? defaultOverviewItemKinds
  const isSaving = pending.scope === scopeKey && pending.count > 0
  const saveStatus = useSaveStatus(isSaving, saveError !== null)

  const retry = useCallback(() => refetch(), [refetch])

  function replaceDraft(next: PreferenceDraft | null): void {
    draftRef.current = next
    setDraft(next)
  }

  function adjustPending(delta: number): void {
    setPending(current => ({ scope: scopeKey, count: Math.max(0, (current.scope === scopeKey ? current.count : 0) + delta) }))
  }

  function settleDraft(saved: Partial<UserPreferences>): void {
    const latest = draftRef.current
    if (!latest) return
    const remaining: Partial<UserPreferences> = { ...latest.patch }
    for (const key of Object.keys(saved) as (keyof UserPreferences)[]) {
      const value = remaining[key]
      if (value !== undefined && isSavedValue(key, value as never, saved[key] as never)) delete remaining[key]
    }
    replaceDraft(Object.keys(remaining).length > 0 ? { ...latest, patch: remaining } : null)
  }

  async function savePatch(patch: Partial<UserPreferences>): Promise<boolean> {
    if (!user?.id || !query.data) return false
    const scope = captureWorkspaceCacheScope(`user:${user.id}`)
    const task = tasks.start()
    if (task.signal.aborted) return false
    adjustPending(1)
    setSaveError(null)
    try {
      await queueWorkspaceMutation(scope, 'preferences', async () => {
        await saveUserPreferences(patch)
        if (!isCurrentWorkspaceCacheScope(scope)) return
        await queryClient.invalidateQueries({ queryKey, exact: true, refetchType: 'none' })
        await queryClient.fetchQuery({ ...consoleQueryPolicy('preferences'), queryKey, queryFn: fetchUserPreferences, staleTime: 0 })
      })
      if (task.signal.aborted || !isCurrentWorkspaceCacheScope(scope)) return false
      settleDraft(patch)
      return true
    } catch (cause) {
      if (!task.signal.aborted && isCurrentWorkspaceCacheScope(scope)) setSaveError(cause instanceof Error ? cause : new Error('Please try again.'))
      return false
    } finally {
      tasks.finish(task)
      if (!task.signal.aborted) adjustPending(-1)
    }
  }

  function changePreference(patch: Partial<UserPreferences>): Promise<boolean> {
    if (!user?.id) return Promise.resolve(false)
    const current = draftRef.current?.userId === user.id ? draftRef.current.patch : {}
    const next = { ...current, ...patch }
    replaceDraft({ userId: user.id, patch: next })
    return savePatch(next)
  }

  async function changeDefaultCalendarView(value: string | null): Promise<void> {
    const view = calendarViewOptions.find(option => option.value === value)?.value
    if (view && view !== defaultCalendarView) await changePreference({ defaultCalendarView: view })
  }

  async function changeOverviewItemKinds(values: string[]): Promise<void> {
    const kinds = normalizeOverviewItemKinds(values)
    if (!equalOverviewItemKinds(kinds, overviewItemKinds)) await changePreference({ overviewItemKinds: kinds })
  }

  async function retrySave(): Promise<void> {
    const patch = draftRef.current?.userId === user?.id ? draftRef.current?.patch : undefined
    if (patch) await savePatch(patch)
  }

  return {
    state: { defaultCalendarView, overviewItemKinds, isLoading: query.isPending, isSaving, saveStatus, error: query.data === undefined ? query.error : null },
    actions: { changeDefaultCalendarView, changeOverviewItemKinds, retrySave, retry },
    meta: { viewOptions: calendarViewOptions, overviewItemOptions },
  }
}
