export type WorkspaceCacheScope = { workspaceId: string; session: number; revision: number }
let session = 0
const workspaceAccess = new Map<string, { revision: number; readable: boolean }>()
const listeners = new Set<() => void>()
let notificationPending = false
export function getWorkspaceCacheSession(): number { return session }

export function subscribeWorkspaceCacheLifecycle(listener: () => void): () => void {
  listeners.add(listener)
  return () => { listeners.delete(listener) }
}

export function notifyWorkspaceCacheLifecycle(): void {
  if (notificationPending) return
  notificationPending = true
  queueMicrotask(() => {
    notificationPending = false
    for (const listener of listeners) listener()
  })
}

export function captureWorkspaceCacheScope(workspaceId: string): WorkspaceCacheScope {
  return { workspaceId, session, revision: getWorkspaceCacheRevision(workspaceId) }
}

export function isCurrentWorkspaceCacheScope(scope: WorkspaceCacheScope): boolean {
  return scope.session === session && scope.revision === getWorkspaceCacheRevision(scope.workspaceId)
    && hasWorkspaceCacheReadAccess(scope.workspaceId)
}

export function getWorkspaceCacheRevision(workspaceId: string): number {
  return workspaceAccess.get(workspaceId)?.revision ?? 0
}

export function hasWorkspaceCacheReadAccess(workspaceId: string): boolean {
  return workspaceAccess.get(workspaceId)?.readable ?? true
}

export function setWorkspaceCacheReadAccess(workspaceId: string, readable: boolean): void {
  const current = workspaceAccess.get(workspaceId)
  if (current?.readable === readable) return
  if (!current && readable) {
    workspaceAccess.set(workspaceId, { revision: 0, readable: true })
    return
  }
  workspaceAccess.set(workspaceId, { revision: getWorkspaceCacheRevision(workspaceId) + 1, readable })
  notifyWorkspaceCacheLifecycle()
}

export function getReadableWorkspaceCacheIds(): string[] {
  return [...workspaceAccess.entries()].filter(([, access]) => access.readable).map(([workspaceId]) => workspaceId)
}

export function advanceWorkspaceCacheSession(): void {
  session += 1
  workspaceAccess.clear()
  notifyWorkspaceCacheLifecycle()
}
