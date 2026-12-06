import { authorizeOAuthRequest, writeOAuthFailure } from './integration-oauth-http.js'
import { beginIntegrationDisconnect, completeIntegrationDisconnect } from './integration-oauth-lifecycle.js'
import type { IntegrationProvider } from './integration-oauth-store.js'
import type { ApiHandler } from './route-dispatch.js'
import { revokeYouTubeToken } from './youtube-oauth.js'
import { resolveZoomOAuthConfig, revokeZoomAccessToken } from './zoom-oauth.js'

export function createIntegrationOAuthRevokeHandler(provider: IntegrationProvider): ApiHandler {
  return async function handler(request, response): Promise<void> {
    try {
      const context = await authorizeOAuthRequest(request, response, provider, 'revoke')
      if (!context) return
      const operation = await beginIntegrationDisconnect(provider, context.workspaceId)
      let providerRevocationFailed = false
      if (operation.tokens) {
        try {
          if (provider === 'youtube') await revokeYouTubeToken(operation.tokens.accessToken)
          else await revokeZoomAccessToken(resolveZoomOAuthConfig(process.env), operation.tokens.accessToken)
        } catch { providerRevocationFailed = true }
      }
      // Uncertain remote completion keeps the bounded lease; a process crash
      // cannot permit a fresh grant while the old revocation is still in flight.
      if (!providerRevocationFailed) await completeIntegrationDisconnect(provider, operation.leaseId)
      response.status(200).json({ ok: true, providerRevocationFailed, generation: operation.generation })
    } catch (error) { writeOAuthFailure(response, provider, error) }
  }
}
