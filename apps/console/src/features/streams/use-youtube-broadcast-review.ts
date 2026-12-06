import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react"
import type { RefObject } from "react"
import type { YouTubeBroadcastSyncRow } from "@moc/utils/youtube-broadcast"
import { getErrorMessage } from "@moc/utils/get-error-message"
import { formatDateTime } from "@moc/utils/date-format"
import { fetchYouTubeBroadcastReview } from "@/data/fetch-youtube-broadcast-review"
import { useWorkspace } from "@/lib/workspace-context"

type ReviewScope = { id: string; provider: string | null; workspaceId: string | null; generation: string | null } | null
export type YouTubeBroadcastReviewItem = { id: string; title: string; lifecycle: string; lifecycleColor: "blue" | "gray" | "green" | "orange"; scheduledAt: string; studioHref: string }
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

function lifecyclePresentation(value: string): { label: string; color: YouTubeBroadcastReviewItem["lifecycleColor"] } {
  if (value === "live" || value === "liveStarting") return { label: "Live", color: "green" }
  if (value === "testing" || value === "testStarting") return { label: "Testing", color: "orange" }
  if (value === "ready") return { label: "Ready", color: "blue" }
  if (value === "complete") return { label: "Complete", color: "gray" }
  return { label: "Upcoming", color: "gray" }
}

function toReviewItem(broadcast: YouTubeBroadcastSyncRow): YouTubeBroadcastReviewItem {
  const lifecycle = lifecyclePresentation(broadcast.status.lifeCycleStatus)
  return {
    id: broadcast.id,
    title: broadcast.snippet.title || "Untitled broadcast",
    lifecycle: lifecycle.label,
    lifecycleColor: lifecycle.color,
    scheduledAt: formatDateTime(broadcast.snippet.scheduledStartTime ?? null, { fallback: "No schedule" }),
    studioHref: `https://studio.youtube.com/video/${encodeURIComponent(broadcast.id)}/edit`,
  }
}

export function useYouTubeBroadcastReview(reviewScope: ReviewScope, enabled: boolean, panelRef: RefObject<HTMLElement | null>, triggerRef: RefObject<HTMLButtonElement | null>) {
  const { currentWorkspaceId } = useWorkspace()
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
    if (!visible.isOpen) return
    panelRef.current?.scrollIntoView({ block: "nearest" })
    panelRef.current?.focus()
  }, [panelRef, scopeKey, visible.isOpen])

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

  return {
    state: visible,
    actions: { open: load, retry: load, close },
    meta: { studioHref: visible.channelId ? `https://studio.youtube.com/channel/${encodeURIComponent(visible.channelId)}/videos/live` : "https://studio.youtube.com" },
  }
}
