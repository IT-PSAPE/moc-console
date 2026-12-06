import { isCurrentWorkspaceCacheScope, type WorkspaceCacheScope } from './workspace-cache-scope'

const pending = new Map<string, Promise<void>>()

export function queueWorkspaceMutation<T>(scope: WorkspaceCacheScope, entity: string, operation: () => Promise<T>): Promise<T> {
  const key = `${scope.session}:${scope.workspaceId}:${scope.revision}:${entity}`
  const previous = pending.get(key) ?? Promise.resolve()
  const result = previous.then(() => {
    if (!isCurrentWorkspaceCacheScope(scope)) throw new Error('Workspace access changed. Please try again.')
    return operation()
  })
  const settled = result.then(() => undefined, () => undefined)
  pending.set(key, settled)
  void settled.finally(() => { if (pending.get(key) === settled) pending.delete(key) })
  return result
}
