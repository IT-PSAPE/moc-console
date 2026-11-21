import { useCallback } from 'react'
import { markConnectionForReauthentication } from '@/data/provider-connection-cache'
import type { WorkspaceCacheScope } from '@/data/workspace-cache-scope'

type ConnectionRecord = { id: string; generation?: string; status: 'active' | 'reauth_required' }

export function useConnectionPublication<Connection extends ConnectionRecord>(resource: string, scope: WorkspaceCacheScope | null, replace: (connection: Connection | null) => void): (connection: Connection | null) => void {
  return useCallback((connection: Connection | null): void => {
    if (connection?.status === 'reauth_required') {
      if (scope) markConnectionForReauthentication(scope, resource, connection)
    } else replace(connection)
  }, [replace, resource, scope])
}
