import { useEffect, useMemo, useState } from "react"
import { isRequestTrackingQuery, normalizeRequestTrackingCode } from "@moc/types/tracking-code"
import { fetchRequestById, fetchRequestByTrackingCode } from "@/data/fetch-requests"
import { isCurrentWorkspaceCacheScope } from "@/data/workspace-cache-scope"
import { reconcileWorkspaceEntityData, setWorkspaceDetailData } from "@/data/workspace-resource-cache"
import { useWorkspaceCacheScope } from "@/hooks/use-workspace-cache-lifecycle"
import { useWorkspaceDetail } from "@/hooks/use-workspace-detail"
import { useWorkspace } from "@/lib/workspace-context"

type Lookup = { code: string; workspaceId: string; attempt: number }
type LookupResult = { lookup: Lookup; requestId?: string; error: Error | null }

export function useRequestTrackingLookup(query: string) {
  const { currentWorkspaceId, role } = useWorkspace()
  const scope = useWorkspaceCacheScope(role?.can_read === true ? currentWorkspaceId : null)
  const code = normalizeRequestTrackingCode(query)
  const isTrackingQuery = isRequestTrackingQuery(query)
  const [attempt, setAttempt] = useState(0)
  const [result, setResult] = useState<LookupResult | null>(null)
  const lookup = useMemo<Lookup | null>(() => scope && code ? { code, workspaceId: scope.workspaceId, attempt } : null, [scope, code, attempt])
  const current = result?.lookup === lookup ? result : null
  const detail = useWorkspaceDetail({ fetcher: fetchRequestById, id: current?.requestId, workspaceId: scope?.workspaceId ?? null, resource: "requests" })

  useEffect(() => {
    if (!lookup || !scope) return
    let cancelled = false
    const timer = setTimeout(async () => {
      try {
        const matched = await fetchRequestByTrackingCode(lookup.code, lookup.workspaceId)
        if (cancelled || !isCurrentWorkspaceCacheScope(scope)) return
        const request = matched && reconcileWorkspaceEntityData(lookup.workspaceId, "requests", matched, ["requests:active", "requests:archived"])
        if (request) setWorkspaceDetailData(lookup.workspaceId, "requests", request.id, request)
        setResult({ lookup, requestId: request?.id, error: null })
      } catch (error) {
        if (!cancelled && isCurrentWorkspaceCacheScope(scope)) setResult({ lookup, error: error instanceof Error ? error : new Error("Couldn't look up the tracking code") })
      }
    }, 200)
    return () => {
      cancelled = true
      clearTimeout(timer)
    }
  }, [lookup, scope])

  function retry(): void {
    setAttempt((previous) => previous + 1)
  }

  const isLoading = (lookup !== null && current === null) || detail.isLoading
  const error = current?.error ?? detail.error
  const message = isLoading ? "Looking up tracking code…"
    : error ? "Couldn't look up the tracking code"
    : isTrackingQuery && !code ? "Enter the full request tracking code"
    : "No request matches this tracking code"
  return { isTrackingQuery, request: detail.data, error, isLoading, message, retry }
}
