import { isProviderRequestError, type ProviderRequestError } from "@/lib/provider-request-error"
import { useCallback, useMemo, useState } from "react"
import { useTaskLifetime } from '@/hooks/use-task-lifetime'

type ReauthableConnection = {
  id?: string
  generation?: string
  status: "active" | "reauth_required"
}

/**
 * Keeps the last actionable provider failure close to the streams screen. A
 * stored connection can become unusable between refreshes, so callers must be
 * able to disable provider actions immediately instead of waiting for the
 * connection row to reload.
 */
export function useProviderFailure<Connection extends ReauthableConnection>(connection: Connection | null, setConnection: (connection: Connection | null) => void) {
  const scope = `${connection?.id}:${connection?.generation}`
  const [savedFailure, setFailure] = useState<{ scope: string; error: ProviderRequestError | null } | null>(null)
  const failure = savedFailure?.scope === scope ? savedFailure.error : null
  const { start, finish } = useTaskLifetime(scope)

  const record = useCallback((error: unknown): ProviderRequestError | null => {
    const providerError = isProviderRequestError(error) ? error : null
    const task = start()
    if (task.signal.aborted) return providerError
    setFailure({ scope, error: providerError })
    if (providerError?.needsConnection && connection && connection.status !== "reauth_required") {
      const reauthConnection = { ...connection, status: "reauth_required" } as Connection
      setConnection(reauthConnection)
    }
    finish(task)
    return providerError
  }, [connection, finish, scope, setConnection, start])

  const clear = useCallback(() => {
    const task = start()
    if (!task.signal.aborted) setFailure(null)
    finish(task)
  }, [finish, start])

  const actions = useMemo(() => ({ record, clear }), [clear, record])
  const meta = useMemo(() => ({
    needsConnection: failure?.needsConnection === true,
    needsConfiguration: failure?.needsConfiguration === true,
    isTransient: failure?.isTransient === true,
  }), [failure])

  return {
    state: { failure },
    actions,
    meta,
  }
}
