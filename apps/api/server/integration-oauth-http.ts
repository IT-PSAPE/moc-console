import { AuthError, AuthServiceUnavailableError, requireAuthenticatedSession, type AuthenticatedSession } from './auth-guard.js'
import { applyCors } from './cors.js'
import { normaliseHeaders, type ApiRequest, type ApiResponse } from './http.js'
import type { IntegrationProvider } from './integration-oauth-store.js'
import { allowOAuthMutation } from './oauth-rate-limit.js'
import { providerFailure } from './provider-failure.js'
import { WorkspaceAccessError, requireWorkspacePermission } from './workspace-access.js'
import { resolveZoomRedirectUri } from './zoom-oauth.js'
import { ProviderRouteError } from './provider-route-policy.js'

type OAuthRequest = { actor: AuthenticatedSession; workspaceId: string; body: Record<string, unknown> }

export async function authorizeOAuthRequest(request: ApiRequest, response: ApiResponse, provider: IntegrationProvider, action: 'start' | 'exchange' | 'revoke'): Promise<OAuthRequest | null> {
  if (applyCors(request, response)) return null
  response.setHeader('Content-Type', 'application/json')
  if (request.method !== 'POST') { response.status(405).json({ error: 'Method not allowed' }); return null }
  const actor = await requireAuthenticatedSession(normaliseHeaders(request.headers))
  const body = request.body && typeof request.body === 'object' && !Array.isArray(request.body) ? request.body as Record<string, unknown> : {}
  const workspaceId = typeof body.workspaceId === 'string' ? body.workspaceId : ''
  if (!workspaceId) { response.status(400).json({ error: 'Missing workspace context' }); return null }
  await requireWorkspacePermission(actor.userId, workspaceId, 'can_manage_roles')
  if (!await allowOAuthMutation(response, actor.userId, workspaceId, provider, action)) return null
  return { actor, workspaceId, body }
}

export function resolveIntegrationRedirect(provider: IntegrationProvider, value: unknown): string {
  if (typeof value !== 'string') throw new ProviderRouteError('Missing OAuth redirect URI')
  let url: URL
  try { url = new URL(value) } catch { throw new ProviderRouteError('Invalid OAuth redirect URI') }
  if (provider === 'zoom') {
    if (value !== resolveZoomRedirectUri(process.env)) throw new ProviderRouteError('Invalid Zoom redirect URI')
  } else if (url.protocol !== 'https:' || url.origin !== process.env.MOC_CONSOLE_ORIGIN) {
    throw new ProviderRouteError('Invalid YouTube redirect URI')
  }
  return value
}

export async function recheckOAuthActor(request: ApiRequest, actor: AuthenticatedSession, workspaceId: string): Promise<void> {
  const current = await requireAuthenticatedSession(normaliseHeaders(request.headers))
  if (current.userId !== actor.userId || current.sessionId !== actor.sessionId) throw new AuthError('Your sign-in changed')
  await requireWorkspacePermission(actor.userId, workspaceId, 'can_manage_roles')
}

export function writeOAuthFailure(response: ApiResponse, provider: IntegrationProvider, error: unknown): void {
  if (error instanceof AuthError) { response.status(401).json({ error: 'Unauthorized' }); return }
  if (error instanceof AuthServiceUnavailableError) {
    response.status(error.status).json({ error: error.message, code: 'service_unavailable' })
    return
  }
  if (error instanceof WorkspaceAccessError) { response.status(403).json({ error: error.message }); return }
  const failure = providerFailure(provider === 'youtube' ? 'YouTube' : 'Zoom', error)
  response.status(failure.status).json(failure.body)
}
