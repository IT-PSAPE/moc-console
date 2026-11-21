import { useCallback, useMemo, useSyncExternalStore } from 'react'
import { getCurrentWorkspaceGeneration } from '@/data/current-workspace'
import { getWorkspaceCacheRevision, getWorkspaceCacheSession, hasWorkspaceCacheReadAccess, subscribeWorkspaceCacheLifecycle, type WorkspaceCacheScope } from '@/data/workspace-cache-scope'

/** Mutable cache epochs must be observed as external state, including in compiled hooks. */
export function useWorkspaceCacheLifecycle(): { generation: number; session: number } {
  const generation = useSyncExternalStore(subscribeWorkspaceCacheLifecycle, getCurrentWorkspaceGeneration, getCurrentWorkspaceGeneration)
  const session = useSyncExternalStore(subscribeWorkspaceCacheLifecycle, getWorkspaceCacheSession, getWorkspaceCacheSession)
  return { generation, session }
}

export function useWorkspaceCacheScope(workspaceId: string | null): WorkspaceCacheScope | null {
  const session = useSyncExternalStore(subscribeWorkspaceCacheLifecycle, getWorkspaceCacheSession, getWorkspaceCacheSession)
  const readRevision = useCallback((): number => workspaceId ? getWorkspaceCacheRevision(workspaceId) : 0, [workspaceId])
  const revision = useSyncExternalStore(subscribeWorkspaceCacheLifecycle, readRevision, readRevision)
  return useMemo(() => workspaceId && hasWorkspaceCacheReadAccess(workspaceId) ? { workspaceId, session, revision } : null, [workspaceId, session, revision])
}
