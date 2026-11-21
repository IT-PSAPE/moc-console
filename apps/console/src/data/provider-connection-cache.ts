import { queryClient } from '@/lib/query-client'
import { isCurrentWorkspaceCacheScope, type WorkspaceCacheScope } from './workspace-cache-scope'
import { workspaceResourceKey } from './workspace-cache-key'

type Connection = { id: string; generation?: string; status: 'active' | 'reauth_required' }

/** A failure hint cannot restore a removed epoch or cancel a canonical reconnect read. */
export function markConnectionForReauthentication<T extends Connection>(scope: WorkspaceCacheScope, resource: string, connection: T): void {
  if (!isCurrentWorkspaceCacheScope(scope)) return
  const key = workspaceResourceKey(scope.workspaceId, resource)
  const current = queryClient.getQueryData<T | null>(key)
  if (!current || current.id !== connection.id || current.generation !== connection.generation) return
  queryClient.setQueryData<T | null>(key, { ...current, status: 'reauth_required' })
  void queryClient.invalidateQueries({ queryKey: key, exact: true, refetchType: 'none' })
}
