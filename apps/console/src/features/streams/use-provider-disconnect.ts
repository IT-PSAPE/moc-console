import { useWorkspaceCacheLifecycle } from '@/hooks/use-workspace-cache-lifecycle'
import { useCallback, useState } from 'react'
import { useFeedback } from '@moc/ui/components/feedback/feedback-provider'
import { getErrorMessage } from '@moc/utils/get-error-message'
import { captureWorkspaceCacheScope, isCurrentWorkspaceCacheScope } from '@/data/workspace-cache-scope'
import { getWorkspaceResourceState } from '@/data/workspace-resource-cache'
import { invalidateWorkspaceScope } from '@/data/workspace-entity-cache'
import { useTaskLifetime } from '@/hooks/use-task-lifetime'

type Connection = { id: string; workspaceId: string; generation: string }
type Options = { connection: Connection | null; provider: string; resource: string; request: () => Promise<unknown>; onDisconnected: () => void }

export function useProviderDisconnect({ connection, provider, resource, request, onDisconnected }: Options) {
  const { session } = useWorkspaceCacheLifecycle()
  const scopeKey = `${connection?.workspaceId}:${connection?.generation}:${session}`
  const { start, finish } = useTaskLifetime(scopeKey)
  const { toast } = useFeedback()
  const [pendingScope, setPendingScope] = useState<string | null>(null)
  const disconnect = useCallback(async (): Promise<void> => {
    if (!connection) return
    const task = start()
    if (task.signal.aborted) return
    const scope = captureWorkspaceCacheScope(connection.workspaceId)
    setPendingScope(scopeKey)
    try {
      await request()
      if (!isCurrentWorkspaceCacheScope(scope)) return
      const current = getWorkspaceResourceState<Connection | null>(scope.workspaceId, resource).data
      if (current && (current.id !== connection.id || current.generation !== connection.generation)) return
      onDisconnected()
      invalidateWorkspaceScope(scope, resource)
      if (!task.signal.aborted) toast({ title: `${provider} disconnected`, variant: 'success' })
    } catch (error) {
      if (!isCurrentWorkspaceCacheScope(scope)) return
      const current = getWorkspaceResourceState<Connection | null>(scope.workspaceId, resource).data
      const sameEpoch = !current || (current.id === connection.id && current.generation === connection.generation)
      if (!task.signal.aborted && sameEpoch) toast({ title: `Failed to disconnect ${provider}`, description: getErrorMessage(error, `The ${provider} connection could not be removed.`), variant: 'error' })
    } finally {
      finish(task)
      if (!task.signal.aborted) setPendingScope(null)
    }
  }, [connection, finish, onDisconnected, provider, request, resource, scopeKey, start, toast])
  return { isDisconnecting: pendingScope === scopeKey, disconnect }
}
