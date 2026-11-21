import { authorizeOAuthRequest, resolveIntegrationRedirect, writeOAuthFailure } from './integration-oauth-http.js'
import { startIntegrationOAuth } from './integration-oauth-lifecycle.js'
import type { IntegrationProvider } from './integration-oauth-store.js'
import type { ApiHandler } from './route-dispatch.js'

export function createIntegrationOAuthStartHandler(provider: IntegrationProvider): ApiHandler {
  return async function handler(request, response): Promise<void> {
    try {
      const context = await authorizeOAuthRequest(request, response, provider, 'start')
      if (!context) return
      const redirectUri = resolveIntegrationRedirect(provider, context.body.redirectUri)
      const attempt = await startIntegrationOAuth(provider, context.workspaceId, context.actor, redirectUri)
      response.status(200).json(attempt)
    } catch (error) { writeOAuthFailure(response, provider, error) }
  }
}
