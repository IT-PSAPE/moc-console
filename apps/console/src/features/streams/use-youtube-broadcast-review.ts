import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react"
import type { RefObject } from "react"
import { youtubeWatchUrl, type YouTubeBroadcastSyncRow } from "@moc/utils/youtube-broadcast"
import { useCopyFeedback } from "@/hooks/use-copy-feedback"
import { getErrorMessage } from "@moc/utils/get-error-message"
import { formatDateTime } from "@moc/utils/date-format"
import { fetchYouTubeBroadcastReview } from "@/data/fetch-youtube-broadcast-review"
import { useWorkspace } from "@/lib/workspace-context"

type ReviewScope = { id: string; provider: string | null; workspaceId: string | null; generation: string | null } | null
export type YouTubeBroadcastReviewItem = { id: string; title: string; lifecycle: string; scheduledAt: string; studioHref: string; watchHref: string }
type ReviewState = {
  scope: string
  isOpen: boolean
  isLoading: boolean
  error: string | null
  channelId: string | null
  channelTitle: string | null
  broadcasts: YouTubeBroadcastReviewItem[]
}

function emptyState(scope: string): ReviewState {
  return { scope, isOpen: false, isLoading: false, error: null, channelId: null, channelTitle: null, broadcasts: [] }
}

function lifecycleLabel(value: string): string {
  if (value === "live" || value === "liveStarting") return "Live"
  if (value === "testing" || value === "testStarting") return "Testing"
  if (value === "ready") return "Ready"
  if (value === "complete") return "Complete"
  return "Upcoming"
}

function toReviewItem(broadcast: YouTubeBroadcastSyncRow): YouTubeBroadcastReviewItem {
  return {
    id: broadcast.id,
    title: broadcast.snippet.title || "Untitled broadcast",
    lifecycle: lifecycleLabel(broadcast.status.lifeCycleStatus),
    scheduledAt: formatDateTime(broadcast.snippet.scheduledStartTime ?? null, { fallback: "No schedule" }),
    watchHref: youtubeWatchUrl(broadcast.id),
    studioHref: `https://studio.youtube.com/video/${encodeURIComponent(broadcast.id)}/edit`,
  }
}

export function useYouTubeBroadcastReview(reviewScope: ReviewScope, enabled: boolean, panelRef: RefObject<HTMLElement | null>, triggerRef: RefObject<HTMLButtonElement | null>) {
  const { currentWorkspaceId } = useWorkspace()
  const copied = useCopyFeedback<string>()
  const baseScope = `${enabled}:${currentWorkspaceId ?? ""}:${reviewScope?.id ?? ""}:${reviewScope?.workspaceId ?? ""}:${reviewScope?.generation ?? ""}`
  const [scopeKey, setScopeKey] = useState(baseScope)
  const [state, setState] = useState<ReviewState>(() => emptyState(scopeKey))
  if (scopeKey !== baseScope) {
    setScopeKey(baseScope)
    setState(emptyState(baseScope))
  }
  const controllerRef = useRef<AbortController | null>(null)
  const scopeRef = useRef(scopeKey)

  useLayoutEffect(() => {
    scopeRef.current = scopeKey
    controllerRef.current?.abort()
    return () => controllerRef.current?.abort()
  }, [scopeKey])

  const visible = state.scope === scopeKey ? state : emptyState(scopeKey)

  useEffect(() => {
    if (!enabled || !reviewScope?.id) return
    if (visible.isOpen) {
      panelRef.current?.focus({ preventScroll: true })
    } else {
      triggerRef.current?.scrollIntoView({ block: "center" })
    }
  }, [enabled, panelRef, reviewScope?.id, scopeKey, triggerRef, visible.isOpen])

  useEffect(() => {
    if (visible.isOpen) panelRef.current?.scrollIntoView({ block: "start" })
  }, [panelRef, visible.isOpen, visible.isLoading])

  const load = useCallback(async () => {
    const requestScope = scopeKey
    controllerRef.current?.abort()
    const controller = new AbortController()
    controllerRef.current = controller
    setState({ ...emptyState(requestScope), isOpen: true, isLoading: true })

    try {
      if (!enabled || reviewScope?.provider !== "youtube" || !reviewScope.workspaceId || !reviewScope.generation) {
        throw new Error("This request is missing its YouTube workspace or connection generation. Review the original channel directly in YouTube Studio.")
      }
      if (currentWorkspaceId !== reviewScope.workspaceId) throw new Error("Switch to the workspace where this YouTube request started before reviewing broadcasts.")
      const result = await fetchYouTubeBroadcastReview(reviewScope.workspaceId, reviewScope.generation, controller.signal)
      if (controller.signal.aborted || scopeRef.current !== requestScope) return
      setState({ scope: requestScope, isOpen: true, isLoading: false, error: null, channelId: result.channelId, channelTitle: result.channelTitle, broadcasts: result.broadcasts.map(toReviewItem) })
    } catch (error) {
      if (controller.signal.aborted || scopeRef.current !== requestScope) return
      setState({ ...emptyState(requestScope), isOpen: true, error: getErrorMessage(error, "YouTube broadcasts could not be reviewed.") })
    }
  }, [currentWorkspaceId, enabled, reviewScope, scopeKey])

  const close = useCallback(() => {
    controllerRef.current?.abort()
    setState(emptyState(scopeKey))
    triggerRef.current?.focus()
  }, [scopeKey, triggerRef])

  function copyLink(broadcast: YouTubeBroadcastReviewItem): void {
    void copied.actions.copy(broadcast.watchHref, broadcast.id)
  }

  return {
    state: { ...visible, copiedId: copied.state.copiedField },
    actions: { open: load, retry: load, close, copyLink },
    meta: { studioHref: visible.channelId ? `https://studio.youtube.com/channel/${encodeURIComponent(visible.channelId)}/videos/live` : "https://studio.youtube.com" },
  }
}
