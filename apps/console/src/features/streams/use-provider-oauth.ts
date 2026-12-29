import { useCallback, useRef } from 'react'
import type { IntegrationProvider } from '@moc/sdk/integrations'
import { useAuth } from '@/lib/auth-context'
import { useWorkspace } from '@/lib/workspace-context'
import { useTaskLifetime } from '@/hooks/use-task-lifetime'
import { moc } from '@/lib/moc-client'
import { saveOAuthAttempt, takeOAuthCallback } from '@/lib/oauth-attempt'
import { useFeedback } from '@moc/ui/components/feedback/feedback-provider'
import { captureWorkspaceCacheScope } from '@/data/workspace-cache-scope'
import { invalidateWorkspaceScope } from '@/data/workspace-entity-cache'
import { getErrorMessage } from '@moc/utils/get-error-message'

type OAuthConfiguration = { provider: IntegrationProvider; label: string; authorizeUrl: string; parameters: Record<string, string> }
export type OAuthCallbackResult = { connected: boolean; error: string | null; workspaceId?: string; generation?: string }

export function useProviderOAuth({ provider, label, authorizeUrl, parameters }: OAuthConfiguration): { startOAuthFlow: () => Promise<void>; handleOAuthCallback: () => Promise<OAuthCallbackResult> } {
  const { session, user } = useAuth()
  const { currentWorkspaceId } = useWorkspace()
  const { toast } = useFeedback()
  const userId = user?.id
  const sessionId = session?.id
  const { start: startTask, finish: finishTask } = useTaskLifetime(`${userId}:${sessionId}:${currentWorkspaceId}`)
  const startingRef = useRef(false)
  const callbackRef = useRef<{ actor: string; result: Promise<OAuthCallbackResult> } | null>(null)

  const startOAuthFlow = useCallback(async (): Promise<void> => {
    if (startingRef.current) return
    startingRef.current = true
    const task = startTask()
    try {
      if (task.signal.aborted) return
      if (!userId || !sessionId || !currentWorkspaceId) throw new Error('Sign in and select a workspace before connecting.')
      if (!parameters.client_id || !parameters.redirect_uri) throw new Error(`${label} connection is not configured.`)
      const { state, generation } = await moc.integrations.startOAuth(provider, currentWorkspaceId, parameters.redirect_uri, task.signal)
      if (task.signal.aborted) return
      saveOAuthAttempt(provider, { state, generation, workspaceId: currentWorkspaceId, userId, sessionId, redirectUri: parameters.redirect_uri })
      window.location.assign(`${authorizeUrl}?${new URLSearchParams({ ...parameters, state })}`)
    } catch (error) {
      if (!task.signal.aborted) toast({ title: `Couldn't connect ${label}`, description: getErrorMessage(error, 'Please try again.'), variant: 'error' })
    } finally { startingRef.current = false; finishTask(task) }
  }, [authorizeUrl, currentWorkspaceId, label, parameters, provider, sessionId, startTask, finishTask, toast, userId])

  const handleOAuthCallback = useCallback(async (): Promise<OAuthCallbackResult> => {
    const actor = `${userId}:${sessionId}`
    if (callbackRef.current?.actor !== actor) callbackRef.current = null
    if (!callbackRef.current) {
      const callback = takeOAuthCallback(provider)
      if (!callback) return { connected: false, error: null }
      const { attempt, result } = callback
      let request: Promise<OAuthCallbackResult>
      if (result.error) request = Promise.resolve({ connected: false, error: result.error })
      else if (!attempt || attempt.state !== result.state || attempt.userId !== userId || attempt.sessionId !== sessionId || !result.code) {
        request = Promise.resolve({ connected: false, error: 'Your sign-in or connection request changed. Please connect again.' })
      } else {
        const exchange = provider === 'youtube' ? moc.integrations.exchangeYouTubeCode : moc.integrations.exchangeZoomCode
        const scope = captureWorkspaceCacheScope(attempt.workspaceId)
        request = exchange(result.code, attempt.redirectUri, attempt.workspaceId, attempt.state)
          .then(completion => {
            if (!completion.generation || completion.generation !== attempt.generation) throw new Error('The connection changed. Refresh and try again.')
            invalidateWorkspaceScope(scope, provider === 'youtube' ? 'youtube-connection' : 'zoom-connection')
            return { connected: true, error: null, workspaceId: attempt.workspaceId, generation: completion.generation }
          })
          .catch((error: unknown) => ({ connected: false, error: getErrorMessage(error, `Couldn't connect ${label}`) }))
      }
      callbackRef.current = { actor, result: request }
    }
    const flight = callbackRef.current
    const task = startTask()
    try {
      const outcome = await flight.result
      if (task.signal.aborted) return { connected: false, error: null }
      return outcome
    } finally {
      if (!task.signal.aborted && callbackRef.current === flight) callbackRef.current = null
      finishTask(task)
    }
  }, [label, provider, sessionId, startTask, finishTask, userId])

  return { startOAuthFlow, handleOAuthCallback }
}
