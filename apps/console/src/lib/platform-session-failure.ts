import type { MocApiError } from "@moc/sdk/error"
import type { PlatformRequestObserver } from "@moc/sdk/transport"
import { getCurrentWorkspaceGeneration } from "@/data/current-workspace"
import { captureWorkspaceCacheScope, getWorkspaceCacheSession, isCurrentWorkspaceCacheScope } from "@/data/workspace-cache-scope"

const listeners = new Set<() => void>()

export function subscribePlatformSessionFailure(listener: () => void): () => void {
  listeners.add(listener)
  return () => { listeners.delete(listener) }
}

export function observePlatformRequest(workspaceId: string | undefined): PlatformRequestObserver {
  const session = getWorkspaceCacheSession()
  const workspace = workspaceId ? captureWorkspaceCacheScope(workspaceId) : null
  const generation = getCurrentWorkspaceGeneration()

  function isCurrent(): boolean {
    return session === getWorkspaceCacheSession()
  }

  function reportFailure(error: MocApiError): void {
    if (!isCurrent() || error.status !== 401 || error.code !== "unauthenticated") return
    if (workspace && (generation !== getCurrentWorkspaceGeneration() || !isCurrentWorkspaceCacheScope(workspace))) return
    for (const listener of listeners) listener()
  }

  return { isCurrent, reportFailure }
}
