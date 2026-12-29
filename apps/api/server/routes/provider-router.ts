import type { ApiRequest, ApiResponse } from "../http.js"
import { routeParameterSegments, type ApiHandler } from "../route-dispatch.js"

const OAUTH_ACTIONS = {
  youtube: new Set(["start", "exchange", "refresh", "revoke"]),
  // Zoom also calls back when an account removes the app.
  zoom: new Set(["start", "exchange", "refresh", "revoke", "webhook"]),
}

export type ProviderRouteDependencies = { oauth: ApiHandler; proxy: ApiHandler }

export function createProviderRouter(dependencies: ProviderRouteDependencies, apiFamily: "youtube" | "zoom"): ApiHandler {
  return async function providerRouter(request: ApiRequest, response: ApiResponse): Promise<void> {
    const url = request.url ? new URL(request.url, "http://localhost") : null
    const prefix = `/api/${apiFamily}/`
    const segments = url?.pathname.startsWith(prefix)
      ? url.pathname.slice(prefix.length).split("/").filter(Boolean)
      : routeParameterSegments(request, "path")
    const familyIndex = segments.indexOf(apiFamily)
    const routeSegments = familyIndex >= 0 ? segments.slice(familyIndex + 1) : segments
    const [kind, action] = routeSegments
    const placeholder = kind === "[...path]"
    const rewrittenActions = url?.searchParams.getAll("oauthAction") ?? []
    const oauthAction = kind === "oauth" ? action
      : (kind === "_oauth" || placeholder) && rewrittenActions.length === 1 ? rewrittenActions[0] : undefined
    if (oauthAction && OAUTH_ACTIONS[apiFamily].has(oauthAction)) {
      request.query = { ...request.query, action: oauthAction }
      await dependencies.oauth(request, response)
      return
    }
    const hasProxyPath = url?.searchParams.has("rewrittenPath") || url?.searchParams.has("providerPath")
    if (kind === "_proxy" || (placeholder && hasProxyPath) || kind === (apiFamily === "youtube" ? "v3" : "v2")) {
      await dependencies.proxy(request, response)
      return
    }
    response.status(404).json({ error: "Not found" })
  }
}
