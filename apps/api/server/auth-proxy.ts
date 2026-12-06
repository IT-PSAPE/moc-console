import { isIP } from "node:net"
import { isAuthMethodAllowed, isGoogleSignInBody, parseEmailSignInBody } from "../../../packages/backend/src/auth/routes.js"
import { getAuthConfiguration } from "../../../packages/backend/src/auth/configuration.js"
import { dispatchAuth, type AuthHandler } from "../../../packages/backend/src/auth/session.js"
import type { ApiRequest } from "./http.js"
import { headerValue } from "./http.js"
import { consumeRateLimit, hashRateLimitSubject, hashRateLimitRequestSubject, RATE_LIMIT_POLICIES, writeRateLimitExceeded, writeRateLimitUnavailable } from "./rate-limit.js"
import { authErrorResponse, authRequestPath, jsonAuthBody, MAX_AUTH_BODY_BYTES, normalizeAuthOrigins, trustedRequestOrigin, type AuthProxyResponse } from "./auth-proxy-helpers.js"

export type AuthProxyOptions = {
  canonicalOrigin: string
  trustedOrigins: readonly string[]
  dispatch?: AuthHandler
  limitPasswordSignIn?: typeof consumeRateLimit
}

// Forward only the address asserted by Vercel, not client-supplied proxy headers.
export function trustedAuthClientAddress(headers: ApiRequest["headers"]): string | undefined {
  if (process.env.VERCEL !== "1") return undefined
  const address = headerValue(headers, "x-vercel-forwarded-for")?.trim()
  return address && isIP(address) ? address : undefined
}

export function createAuthProxyHandler(options: AuthProxyOptions) {
  const trustedOrigins = normalizeAuthOrigins(options.trustedOrigins)
  const dispatch = options.dispatch ?? dispatchAuth

  return async function handleAuthProxy(request: ApiRequest, response: AuthProxyResponse): Promise<void> {
    response.setHeader("Cache-Control", "no-store")
    const method = (request.method ?? "GET").toUpperCase()
    if (method !== "GET" && method !== "POST") {
      response.setHeader("Allow", "GET, POST")
      authErrorResponse(response, 405, "method_not_allowed", "Method not allowed")
      return
    }

    const path = authRequestPath(request)
    if (!path) {
      authErrorResponse(response, 404, "not_found", "Auth route not found")
      return
    }

    if (!isAuthMethodAllowed(path.path, method)) {
      authErrorResponse(response, 405, "method_not_allowed", "Method not allowed")
      return
    }

    const origin = trustedRequestOrigin(request, options.canonicalOrigin, trustedOrigins)
    if (!origin) {
      authErrorResponse(response, 403, "untrusted_origin", "Request origin is not allowed")
      return
    }

    const body = method === "POST" ? jsonAuthBody(request.body) : ""
    if (Buffer.byteLength(body, "utf8") > MAX_AUTH_BODY_BYTES) {
      authErrorResponse(response, 413, "request_too_large", "Auth request body is too large")
      return
    }
    const callerContentType = headerValue(request.headers, "content-type")
    if (method === "POST" && callerContentType && !callerContentType.toLowerCase().startsWith("application/json")) {
      authErrorResponse(response, 415, "unsupported_media_type", "Auth requests must use JSON")
      return
    }

    if (path.path === "/api/auth/sign-in/social" && !isGoogleSignInBody(body)) {
      authErrorResponse(response, 400, "invalid_sign_in", "Use Google sign-in with a console callback URL")
      return
    }

    const passwordSignIn = path.path === "/api/auth/sign-in/email"
    const credentials = passwordSignIn ? parseEmailSignInBody(body) : null
    if (passwordSignIn) {
      if (!credentials || !callerContentType?.toLowerCase().startsWith("application/json")) {
        authErrorResponse(response, 400, "invalid_sign_in", "Enter your email and password.")
        return
      }
      const limit = options.limitPasswordSignIn ?? consumeRateLimit
      try {
        const client = await limit(RATE_LIMIT_POLICIES.oauthMutation,
          hashRateLimitRequestSubject(request, ["legacy-email-sign-in", "client"]))
        if (!client.allowed) {
          writeRateLimitExceeded(response, client)
          return
        }
        const account = await limit(RATE_LIMIT_POLICIES.oauthMutation,
          hashRateLimitSubject(["legacy-email-sign-in", "account", credentials.email]))
        if (!account.allowed) {
          writeRateLimitExceeded(response, account)
          return
        }
      } catch {
        writeRateLimitUnavailable(response)
        return
      }
    }

    const cookie = headerValue(request.headers, "cookie") ?? ""
    const target = new URL(`${path.path}${path.query}`, options.canonicalOrigin)
    const clientAddress = trustedAuthClientAddress(request.headers)
    const headers = new Headers({
      origin,
      ...(clientAddress ? { "x-forwarded-for": clientAddress } : {}),
      "content-type": "application/json",
      ...(cookie ? { cookie } : {}),
    })

    try {
      const upstream = await dispatch(new Request(target, { method, headers, redirect: "manual", ...(method === "POST" ? { body: credentials ? JSON.stringify(credentials) : body } : {}) }))
      response.status(upstream.status)
      response.setHeader("Cache-Control", "no-store")
      const contentType = upstream.headers.get("content-type")
      const location = upstream.headers.get("location")
      if (contentType) response.setHeader("Content-Type", contentType)
      if (location) response.setHeader("Location", location)
      const setCookies = upstream.headers.getSetCookie?.() ?? (upstream.headers.get("set-cookie") ? [upstream.headers.get("set-cookie") as string] : [])
      if (setCookies.length) response.setHeader("Set-Cookie", setCookies)
      // Better Auth responds with both an HttpOnly cookie and the raw session
      // token. The browser only needs the cookie; never expose the token in JSON.
      if (passwordSignIn && upstream.ok) {
        response.json({ ok: true })
        return
      }
      if (passwordSignIn && (upstream.status === 401 || upstream.status === 403)) {
        authErrorResponse(response, 401, "invalid_credentials", "Email or password is incorrect, or this account does not have workspace access.")
        return
      }
      const text = await upstream.text()
      if (response.end) response.end(text)
      else response.json(text ? JSON.parse(text) as unknown : null)
    } catch {
      authErrorResponse(response, 503, "auth_unavailable", "Authentication service is unavailable")
    }
  }
}

export default async function handler(request: ApiRequest, response: AuthProxyResponse): Promise<void> {
  let config: ReturnType<typeof getAuthConfiguration>
  try {
    config = getAuthConfiguration()
  } catch {
    authErrorResponse(response, 503, "auth_unavailable", "Authentication service is not configured")
    return
  }
  await createAuthProxyHandler({ trustedOrigins: config.trustedOrigins, canonicalOrigin: config.publicBaseUrl })(request, response)
}

export function createAuthSessionResolver(options: AuthProxyOptions): (cookie: string, origin?: string, clientAddress?: string) => Promise<unknown> {
  const trustedOrigins = normalizeAuthOrigins(options.trustedOrigins)
  const dispatch = options.dispatch ?? dispatchAuth

  return async function resolveSession(cookie: string, requestedOrigin?: string, clientAddress?: string): Promise<unknown> {
    const origin = trustedRequestOrigin({ headers: { origin: requestedOrigin } }, options.canonicalOrigin, trustedOrigins)
    if (!origin) return null
    const headers = new Headers({ origin, ...(cookie ? { cookie } : {}), ...(clientAddress ? { "x-forwarded-for": clientAddress } : {}) })
    const target = new URL("/api/auth/get-session", options.canonicalOrigin)
    const response = await dispatch(new Request(target, { headers, redirect: "manual" }))
    if (response.status === 401) return null
    if (!response.ok) throw new Error("Auth session lookup failed")
    return await response.json() as unknown
  }
}
