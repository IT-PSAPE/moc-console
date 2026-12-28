import { queryOptions, useQuery, useQueryClient } from "@tanstack/react-query"
import type { BroadcastChange } from "@moc/sdk/broadcasts"
import type { PublicBroadcast } from "@moc/types/broadcast/broadcast"
import { fetchBroadcastById, fetchPublicBroadcast } from "@/data/fetch-public-broadcast"
import { moc } from "@/lib/moc-client"
import { useEffect, useLayoutEffect, useRef, type FocusEvent, type MouseEvent } from "react"

const DEBOUNCE_MS = 500
const FALLBACK_REFRESH_MS = 60_000
export const publicBroadcastQueryKey = (slug: string | undefined) => ["public-broadcast", slug ?? null] as const
export const publicBroadcastQuery = (slug: string | undefined) => queryOptions({
  queryKey: publicBroadcastQueryKey(slug),
  queryFn: () => fetchPublicBroadcast(slug as string),
  staleTime: FALLBACK_REFRESH_MS,
})
export const publicBroadcastByIdQueryKey = (id: string) => ["public-broadcast-by-id", id] as const

export function usePublicBroadcast(slug: string | undefined) {
  const queryClient = useQueryClient()
  const refreshActions = useRef<{ schedule: () => void; refresh: () => void } | null>(null)
  const retryFocusSlug = useRef<string | null>(null)
  const query = useQuery({
    ...publicBroadcastQuery(slug),
    enabled: Boolean(slug),
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
  })
  const broadcast = slug ? query.data ?? null : null
  const broadcastId = broadcast?.id
  const { refetch } = query

  useEffect(() => {
    if (!slug) return
    const key = publicBroadcastQueryKey(slug)
    let active = true
    let inFlight = false
    let refreshQueued = false
    let debounceTimer: ReturnType<typeof setTimeout> | undefined

    async function refreshBroadcast(): Promise<void> {
      if (inFlight) {
        refreshQueued = true
        return
      }
      inFlight = true
      try {
        const current = queryClient.getQueryData<PublicBroadcast | null>(key)
        if (!current) {
          // The initial slug query can already be in flight when visibility changes.
          if (queryClient.getQueryState(key)?.fetchStatus === "fetching") refreshQueued = true
          await refetch({ cancelRefetch: false })
          return
        }
        const next = await queryClient.fetchQuery({
          queryKey: publicBroadcastByIdQueryKey(current.id),
          queryFn: () => fetchBroadcastById(current.id),
          staleTime: 0,
        })
        if (active) queryClient.setQueryData(key, next)
      } catch {
        // Keep the last successful public broadcast visible during background errors.
      } finally {
        inFlight = false
        if (active && refreshQueued) {
          refreshQueued = false
          if (debounceTimer === undefined) void refreshBroadcast()
        }
      }
    }

    function refreshWhenIdle(): void {
      if (debounceTimer === undefined) void refreshBroadcast()
    }

    function runScheduledRefresh(): void {
      debounceTimer = undefined
      void refreshBroadcast()
    }

    function scheduleRefetch(): void {
      clearTimeout(debounceTimer)
      debounceTimer = setTimeout(runScheduledRefresh, DEBOUNCE_MS)
    }

    function handleVisibilityChange(): void {
      if (document.visibilityState === "visible") scheduleRefetch()
    }

    refreshActions.current = { schedule: scheduleRefetch, refresh: refreshWhenIdle }
    document.addEventListener("visibilitychange", handleVisibilityChange)
    // The browser does not refetch on reconnect for us (refetchOnReconnect is off), so the queue is refreshed here.
    window.addEventListener("online", scheduleRefetch)

    return () => {
      active = false
      refreshActions.current = null
      clearTimeout(debounceTimer)
      document.removeEventListener("visibilitychange", handleVisibilityChange)
      window.removeEventListener("online", scheduleRefetch)
    }
  }, [queryClient, refetch, slug])

  useEffect(() => {
    if (!slug || !broadcastId) return
    const key = publicBroadcastQueryKey(slug)

    function handleChange(change: BroadcastChange): void {
      const revision = queryClient.getQueryData<PublicBroadcast | null>(key)?.revision
      if (change.type === "changed" && revision && BigInt(change.revision) <= BigInt(revision)) return
      refreshActions.current?.schedule()
    }

    function poll(): void {
      refreshActions.current?.refresh()
    }

    const revision = queryClient.getQueryData<PublicBroadcast | null>(key)?.revision
    const unsubscribe = moc.broadcasts.subscribe(broadcastId, handleChange, revision)
    const interval = setInterval(poll, FALLBACK_REFRESH_MS)
    return () => { clearInterval(interval); unsubscribe() }
  }, [broadcastId, queryClient, slug])

  const hasLoadError = !broadcast && (query.isError || (query.isPending && query.errorUpdatedAt > 0))
  const isLoading = Boolean(slug) && query.isPending && !hasLoadError
  const isRetrying = !broadcast && !isLoading && query.isFetching

  useLayoutEffect(() => {
    const focusSlug = retryFocusSlug.current
    if (focusSlug === null || (focusSlug === slug && isRetrying)) return

    retryFocusSlug.current = null
    if (focusSlug === slug && broadcast && document.activeElement === document.body) {
      document.getElementById("main-content")?.focus({ preventScroll: true })
    }
  }, [broadcast, isRetrying, slug])

  function retry(event: MouseEvent<HTMLButtonElement>): void {
    retryFocusSlug.current = event.currentTarget === document.activeElement ? slug ?? null : null
    if (refreshActions.current) refreshActions.current.refresh()
    else void refetch({ cancelRefetch: false })
  }

  function releaseRetryFocus(event: FocusEvent<HTMLButtonElement>): void {
    if (event.relatedTarget) retryFocusSlug.current = null
  }

  return {
    broadcast,
    isLoading,
    isRetrying,
    error: hasLoadError ? query.error instanceof Error ? query.error.message : "Check your connection and try again." : null,
    retry,
    releaseRetryFocus,
  }
}
