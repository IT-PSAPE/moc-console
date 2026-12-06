import type { IntegrationProvider } from '@moc/sdk/integrations'

export type OAuthAttempt = { state: string; generation: string; workspaceId: string; userId: string; sessionId: string; redirectUri: string }
type OAuthResult = { state: string; code?: string; error?: string }

function attemptKey(provider: IntegrationProvider): string { return `moc_oauth_attempt_${provider}` }
function resultKey(provider: IntegrationProvider): string { return `moc_oauth_result_${provider}` }

export function readOAuthAttempt(provider: IntegrationProvider): OAuthAttempt | null {
  try {
    const value: unknown = JSON.parse(sessionStorage.getItem(attemptKey(provider)) ?? 'null')
    if (!value || typeof value !== 'object' || !('state' in value) || !('workspaceId' in value)
      || !('userId' in value) || !('sessionId' in value) || !('redirectUri' in value) || !('generation' in value)) return null
    if (typeof value.state !== 'string' || typeof value.workspaceId !== 'string' || typeof value.userId !== 'string'
      || typeof value.sessionId !== 'string' || typeof value.redirectUri !== 'string' || typeof value.generation !== 'string') return null
    return { state: value.state, generation: value.generation, workspaceId: value.workspaceId, userId: value.userId, sessionId: value.sessionId, redirectUri: value.redirectUri }
  } catch { return null }
}

export function saveOAuthAttempt(provider: IntegrationProvider, attempt: OAuthAttempt): void {
  sessionStorage.setItem(attemptKey(provider), JSON.stringify(attempt))
  sessionStorage.removeItem(resultKey(provider))
}

export function takeOAuthCallback(provider: IntegrationProvider): { attempt: OAuthAttempt | null; result: OAuthResult } | null {
  const raw = sessionStorage.getItem(resultKey(provider))
  if (!raw) return null
  sessionStorage.removeItem(resultKey(provider))
  const result: OAuthResult = JSON.parse(raw)
  const attempt = readOAuthAttempt(provider)
  if (attempt?.state === result.state) sessionStorage.removeItem(attemptKey(provider))
  return { attempt, result }
}

export function captureOAuthRedirect(): void {
  const params = new URLSearchParams(window.location.search)
  const state = params.get('state') ?? ''
  const provider = state.startsWith('youtube.') ? 'youtube' : state.startsWith('zoom.') ? 'zoom' : null
  if (!provider || (!params.has('code') && !params.has('error'))) return
  const attempt = readOAuthAttempt(provider)
  let result: OAuthResult
  if (!attempt || attempt.state !== state) result = { state, error: 'OAuth state mismatch. Please connect again.' }
  else if (params.has('error')) result = { state, error: params.get('error_description') ?? params.get('error') ?? 'OAuth request was rejected' }
  else result = { state, code: params.get('code') ?? undefined }
  sessionStorage.setItem(resultKey(provider), JSON.stringify(result))
  const cleanUrl = new URL(window.location.href)
  for (const name of ['code', 'scope', 'state', 'iss', 'authuser', 'prompt', 'error', 'error_description']) cleanUrl.searchParams.delete(name)
  window.history.replaceState({}, '', cleanUrl.toString())
}
