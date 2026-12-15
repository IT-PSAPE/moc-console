import { useCallback, useEffect, useMemo, useState } from "react"
import type { ProviderCreateAttempt } from "@moc/types/streams/provider-create-attempt"
import { useFeedback } from "@moc/ui/components/feedback/feedback-provider"
import { getErrorMessage } from "@moc/utils/get-error-message"
import { dismissProviderCreation, fetchPendingProviderCreations, retryProviderCreation, type ProviderCreationRetryResult } from "@/data/retry-provider-creation"
import { useExclusiveTask } from "@/hooks/use-exclusive-task"
import { useTaskLifetime } from "@/hooks/use-task-lifetime"
import { useAuth } from "@/lib/auth-context"
import { useWorkspace } from "@/lib/workspace-context"
import { pendingCreationNoun, toPendingCreationItems, type PendingCreationItem } from "./pending-creation-item"
import { useStreams } from "./streams-provider"

type LoadedCreations = { scope: string; attempts: ProviderCreateAttempt[]; loadedAt: number }

// While a creation is in progress, reload so the row settles without a manual refresh.
const IN_PROGRESS_POLL_MS = 5000

/** Owns the workspace's saved creations that still need finishing, for anyone who can create. */
export function usePendingCreations() {
  const { role, currentWorkspaceId } = useWorkspace()
  const { user } = useAuth()
  const { toast } = useFeedback()
  const { actions: { syncStream, syncMeeting } } = useStreams()
  const userId = user?.id ?? null
  const enabled = role?.can_create === true && currentWorkspaceId !== null
  const scope = `${currentWorkspaceId}:${userId}`
  const { start: startTask, finish: finishTask } = useTaskLifetime(scope)
  const exclusive = useExclusiveTask(scope)
  const [loaded, setLoaded] = useState<LoadedCreations | null>(null)
  const [refreshCount, setRefreshCount] = useState(0)
  const [retryingId, setRetryingId] = useState<string | null>(null)
  const [dismissTarget, setDismissTarget] = useState<PendingCreationItem | null>(null)
  const [dismissOpen, setDismissOpen] = useState(false)
  const [dismissError, setDismissError] = useState<string | null>(null)

  const current = enabled && loaded?.scope === scope ? loaded : null
  const items = useMemo(() => current ? toPendingCreationItems(current.attempts, userId, current.loadedAt) : [], [current, userId])
  const hasInProgress = items.some((item) => item.isInProgress)

  const refresh = useCallback(async (): Promise<void> => {
    if (!enabled || !currentWorkspaceId) return
    const controller = startTask()
    try {
      const attempts = await fetchPendingProviderCreations(currentWorkspaceId)
      if (!controller.signal.aborted) setLoaded({ scope, attempts, loadedAt: Date.now() })
    } catch {
      // The last loaded list stays visible; the next refresh replaces it.
    } finally {
      finishTask(controller)
      if (!controller.signal.aborted) setRefreshCount((count) => count + 1)
    }
  }, [currentWorkspaceId, enabled, finishTask, scope, startTask])

  useEffect(() => {
    void Promise.resolve().then(refresh)
  }, [refresh])

  useEffect(() => {
    if (!hasInProgress) return
    const timer = setTimeout(() => { void refresh() }, IN_PROGRESS_POLL_MS)
    return () => clearTimeout(timer)
  }, [hasInProgress, refreshCount, refresh])

  function publishCreated(result: ProviderCreationRetryResult): void {
    if (result.provider === "youtube") syncStream(result.stream)
    else syncMeeting(result.meeting)
    const title = result.provider === "youtube" ? "Stream created" : "Meeting created"
    toast(result.warning ? { title, description: result.warning, variant: "warning" } : { title, variant: "success" })
  }

  async function runRetry(item: PendingCreationItem, signal: AbortSignal): Promise<void> {
    setRetryingId(item.id)
    try {
      publishCreated(await retryProviderCreation(item.attempt))
    } catch (error) {
      toast({ title: `Couldn't create ${pendingCreationNoun[item.provider]}`, description: getErrorMessage(error, "The creation could not be finished."), variant: "error" })
    } finally {
      await refresh()
      if (!signal.aborted) setRetryingId(null)
    }
  }

  async function retry(item: PendingCreationItem): Promise<void> {
    await exclusive.actions.run((signal) => runRetry(item, signal))
  }

  function requestDismiss(item: PendingCreationItem): void {
    setDismissTarget(item)
    setDismissError(null)
    setDismissOpen(true)
  }

  async function runDismiss(item: PendingCreationItem): Promise<void> {
    try {
      await dismissProviderCreation(item.attempt)
      setDismissOpen(false)
      await refresh()
    } catch (error) {
      setDismissError(getErrorMessage(error, "The creation could not be dismissed."))
    }
  }

  async function confirmDismiss(): Promise<void> {
    if (!dismissTarget) return
    const item = dismissTarget
    await exclusive.actions.run(() => runDismiss(item))
  }

  return {
    state: { items, retryingId, dismissTarget, dismissOpen, dismissError },
    actions: { refresh, retry, requestDismiss, setDismissOpen, confirmDismiss },
    meta: { isVisible: items.length > 0, isBusy: exclusive.state.isPending },
  }
}
