import { describe, expect, it } from "vitest"
import { createAuthProxyHandler, createAuthSessionResolver, trustedAuthClientAddress } from "../../../../apps/api/server/auth-proxy.js"
import { authRequestPath } from "../../../../apps/api/server/auth-proxy-helpers.js"

function responseRecorder() {
  const headers = new Map<string, string>()
  let statusCode = 200
  let body: unknown
  return {
    headers,
    get statusCode() { return statusCode },
    set statusCode(value: number) { statusCode = value },
    get body() { return body },
    status(code: number) { statusCode = code; return this },
    json(value: unknown) { body = value },
    setHeader(name: string, value: string | string[]) { headers.set(name.toLowerCase(), Array.isArray(value) ? value.join("\n") : value) },
    end(value?: unknown) { body = typeof value === "string" ? JSON.parse(value) as unknown : value },
  }
}

describe("auth proxy", () => {
  it("preserves the single Vercel-asserted client IP during session lookup", async () => {
    const previous = process.env.VERCEL
    process.env.VERCEL = "1"
    try {
      expect(trustedAuthClientAddress({ "x-forwarded-for": "192.0.2.99" })).toBeUndefined()
      expect(trustedAuthClientAddress({ "x-vercel-forwarded-for": "192.0.2.3, 192.0.2.4" })).toBeUndefined()
      const address = trustedAuthClientAddress({ "x-vercel-forwarded-for": "192.0.2.5" })
      const resolve = createAuthSessionResolver({
        canonicalOrigin: "https://console.test",
        trustedOrigins: ["https://console.test"],
        dispatch: async (request) => {
          expect(request.headers.get("x-forwarded-for")).toBe("192.0.2.5")
          return Response.json(null)
        },
      })
      await resolve("session=abc", "https://console.test", address)
    } finally {
      if (previous === undefined) delete process.env.VERCEL
      else process.env.VERCEL = previous
    }
  })

  it("resolves nested deployment rewrites without forwarding routing metadata", () => {
    expect(authRequestPath({ url: "/api/auth/_proxy?authPath=sign-in%2Fsocial&path=_proxy", headers: {} }))
      .toEqual({ path: "/api/auth/sign-in/social", query: "" })
    expect(authRequestPath({ url: "/api/auth/[...path]?authPath=callback%2Fgoogle&code=test&state=opaque", headers: {} }))
      .toEqual({ path: "/api/auth/callback/google", query: "?code=test&state=opaque" })
    expect(authRequestPath({ url: "/api/auth/get-session?path=get-session", headers: {} }))
      .toEqual({ path: "/api/auth/get-session", query: "" })
  })

  it("rejects missing, ambiguous and unlisted rewritten auth routes", () => {
    for (const url of [
      "/api/auth/_proxy", "/api/auth/_proxy?authPath=admin/list-users",
      "/api/auth/_proxy?authPath=sign-up/email&authPath=sign-in/email",
      "/api/auth/_proxy?authPath=../admin", "/api/other?authPath=sign-up/email",
    ]) expect(authRequestPath({ url, headers: {} })).toBeNull()
  })

  it("dispatches on the canonical origin and relays Better Auth cookie set/clear headers", async () => {
    const calls: Request[] = []
    const handler = createAuthProxyHandler({
      canonicalOrigin: "https://console.example.test",
      trustedOrigins: ["https://console.example.test"],
      dispatch: async (request) => {
        calls.push(request)
        const headers = new Headers({ "content-type": "application/json" })
        headers.append("set-cookie", "better-auth.session_token=opaque; Path=/api; HttpOnly; Secure; SameSite=Lax")
        headers.append("set-cookie", "better-auth.session_token=; Path=/api; HttpOnly; Secure; SameSite=Lax; Max-Age=0")
        return new Response(JSON.stringify({ user: null }), { status: 200, headers })
      },
    })
    const response = responseRecorder()

    await handler({
      method: "POST",
      url: "/api/auth/sign-out",
      headers: {
        origin: "https://console.example.test",
        cookie: "better-auth.session_token=opaque-session",
        "x-moc-auth-signature": "caller-value",
      },
      body: { ignored: true },
    }, response)

    expect(calls).toHaveLength(1)
    expect(calls[0]?.url).toBe("https://console.example.test/api/auth/sign-out")
    expect(calls[0]?.headers.get("origin")).toBe("https://console.example.test")
    expect(calls[0]?.headers.get("cookie")).toBe("better-auth.session_token=opaque-session")
    expect(calls[0]?.headers.get("x-moc-auth-signature")).toBeNull()
    expect(response.statusCode).toBe(200)
    expect(response.headers.get("set-cookie")).toContain("better-auth.session_token=opaque")
    expect(response.headers.get("set-cookie")).toContain("Max-Age=0")
    expect(response.body).toEqual({ user: null })
  })

  it("rejects untrusted origins before dispatch", async () => {
    let dispatched = false
    const handler = createAuthProxyHandler({
      canonicalOrigin: "https://console.example.test",
      trustedOrigins: ["https://console.example.test"],
      dispatch: async () => { dispatched = true; return new Response() },
    })
    const response = responseRecorder()

    await handler({ method: "POST", url: "/api/auth/sign-in/social", headers: { origin: "https://attacker.test" }, body: {} }, response)

    expect(dispatched).toBe(false)
    expect(response.statusCode).toBe(403)
  })
  it("rejects public sign-up, account mutation routes and non-Google or extra sign-in payload fields", async () => {
    let dispatches = 0
    const handler = createAuthProxyHandler({ canonicalOrigin: "https://console.test", trustedOrigins: ["https://console.test"], dispatch: async () => { dispatches += 1; return Response.json({}) } })
    for (const path of ["sign-up/email", "request-password-reset", "verify-email", "change-password", "callback/github"]) {
      const response = responseRecorder()
      await handler({ method: "POST", url: `/api/auth/${path}`, headers: { origin: "https://console.test" }, body: {} }, response)
      expect(response.statusCode).toBe(404)
    }
    for (const extra of [{ provider: "github" }, { idToken: { token: "untrusted" } }, { additionalData: { surname: "untrusted" } }]) {
      const response = responseRecorder()
      await handler({ method: "POST", url: "/api/auth/sign-in/social", headers: { origin: "https://console.test" }, body: { provider: "google", callbackURL: "https://console.test/overview", errorCallbackURL: "https://console.test/login", ...extra } }, response)
      expect(response.statusCode).toBe(400)
    }
    expect(dispatches).toBe(0)
  })

  it("limits legacy sign-in and returns only the HttpOnly cookie", async () => {
    const keys = new Set<string>()
    const handler = createAuthProxyHandler({
      canonicalOrigin: "https://console.test", trustedOrigins: ["https://console.test"],
      limitPasswordSignIn: async (policy, subject) => {
        expect(policy.failureMode).toBe("closed")
        keys.add(subject)
        return { allowed: true, remaining: 1, limit: 20, retryAfterSeconds: null, degraded: false }
      },
      dispatch: async (request) => {
        expect(await request.json()).toEqual({ email: "existing@example.test", password: "fixture password" })
        return Response.json({ token: "do-not-return" }, { headers: { "set-cookie": "session_token=opaque; HttpOnly; Secure" } })
      },
    })
    const response = responseRecorder()
    await handler({ method: "POST", url: "/api/auth/_proxy?authPath=sign-in%2Femail",
      headers: { origin: "https://console.test", "content-type": "application/json" },
      body: { email: " EXISTING@EXAMPLE.TEST ", password: "fixture password" },
    }, response)
    expect(keys.size).toBe(2)
    expect(response.body).toEqual({ ok: true })
    expect(response.headers.get("set-cookie")).toContain("HttpOnly")
  })

  it("rejects extra email sign-in fields and fails closed if protection is unavailable", async () => {
    const handler = createAuthProxyHandler({
      canonicalOrigin: "https://console.test", trustedOrigins: ["https://console.test"],
      limitPasswordSignIn: async () => { throw new Error("fixture outage") },
      dispatch: async () => { throw new Error("should not dispatch") },
    })
    const headers = { origin: "https://console.test", "content-type": "application/json" }
    const body = { email: "existing@example.test", password: "fixture password" }
    const denied = responseRecorder()
    await handler({ method: "POST", url: "/api/auth/sign-in/email", headers, body: { ...body, callbackURL: "https://foreign.test" } }, denied)
    expect(denied.statusCode).toBe(400)
    const unavailable = responseRecorder()
    await handler({ method: "POST", url: "/api/auth/sign-in/email", headers, body }, unavailable)
    expect(unavailable.statusCode).toBe(503)
    expect(unavailable.body).toHaveProperty("code", "rate_limit_unavailable")
  })
})
