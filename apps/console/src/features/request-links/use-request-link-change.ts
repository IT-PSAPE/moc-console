import { setRecordRequest, shouldRefreshRequestLink, type RequestLinkedKind } from "@/data/request-links"
import type { WorkspaceCacheScope } from "@/data/workspace-cache-scope"
import { useExclusiveTask } from "@/hooks/use-exclusive-task"
import { useState } from "react"

export type RequestLinkNotice = { title: string; description: string; variant: "warning" | "error" }

export function useRequestLinkChange(scope: WorkspaceCacheScope | null, source: string, canChange: boolean, load: (force?: boolean) => Promise<void>) {
  const key = `${scope?.session}:${scope?.workspaceId}:${scope?.revision}:${source}`
  const { state: { isPending }, actions: { run } } = useExclusiveTask(key)
  const [feedback, setFeedback] = useState<{ key: string; notice: RequestLinkNotice } | null>(null)

  async function change(kind: RequestLinkedKind, id: string, requestId: string | null, expectedRequestId: string | null): Promise<void> {
    if (!scope || !canChange || requestId === expectedRequestId) return
    await run(async (signal) => {
      setFeedback(null)
      try {
        await setRecordRequest(kind, id, requestId, expectedRequestId, scope.workspaceId)
      } catch (error) {
        if (signal.aborted) return
        if (!shouldRefreshRequestLink(error)) {
          setFeedback({ key, notice: { title: "Could not update request link", description: "Try the change again.", variant: "error" } })
          return
        }
        const notice: RequestLinkNotice = error.status === 404
          ? { title: "The linked record is unavailable", description: "Review the refreshed linked work.", variant: "warning" }
          : { title: "Request link changed", description: "Review the latest links before trying again.", variant: "warning" }
        setFeedback({ key, notice })
      }
      if (!signal.aborted) await load(true)
    })
  }

  return { change, isSaving: isPending, notice: feedback?.key === key ? feedback.notice : null }
}
