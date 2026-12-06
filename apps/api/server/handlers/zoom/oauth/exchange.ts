import { exchangeZoomCode, resolveZoomOAuthConfig } from "../../../zoom-oauth.js"
import { authorizeOAuthRequest, recheckOAuthActor, resolveIntegrationRedirect, writeOAuthFailure } from '../../../integration-oauth-http.js'
import { claimIntegrationOAuth } from '../../../integration-oauth-lifecycle.js'
import { saveIntegrationConnection } from '../../../integration-oauth-store.js'
import type { ApiRequest, ApiResponse } from '../../../http.js'

export default async function handler(request: ApiRequest, response: ApiResponse): Promise<void> {
  try {
    const context = await authorizeOAuthRequest(request, response, 'zoom', 'exchange')
    if (!context) return
    const { actor, workspaceId, body } = context
    if (typeof body.code !== 'string' || !body.code || typeof body.state !== 'string' || !body.state) {
      response.status(400).json({ error: 'Missing OAuth code or attempt state' })
      return
    }
    const redirectUri = resolveIntegrationRedirect('zoom', body.redirectUri)
    const generation = await claimIntegrationOAuth('zoom', workspaceId, actor, body.state, redirectUri)
    const result = await exchangeZoomCode(resolveZoomOAuthConfig(process.env), body.code, redirectUri)
    await recheckOAuthActor(request, actor, workspaceId)
    await saveIntegrationConnection(workspaceId, { provider: 'zoom', connection: { zoomUserId: result.userInfo.zoomUserId, email: result.userInfo.email, displayName: result.userInfo.displayName, connectedBy: actor.userId } }, {
      accessToken: result.access_token, refreshToken: result.refresh_token,
      tokenExpiresAt: new Date(Date.now() + result.expires_in * 1000).toISOString(),
    }, generation)
    response.status(200).json({ userInfo: result.userInfo, generation })
  } catch (error) { writeOAuthFailure(response, 'zoom', error) }
}
