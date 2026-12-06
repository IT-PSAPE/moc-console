import { describe, expect, it } from "vitest"
import { randomUUID } from "node:crypto"
import { createInternalAuthHeaders } from "../../packages/backend/src/auth/internal-request.js"
import { createAuthFunctionHandler } from "../../neon/functions/auth.js"
import { queryRows } from "../../packages/backend/src/database.js"

const secret = "test-service-secret-that-is-long-enough"
const now = 1_800_000_000_000
const trustedOrigin = "https://console.example.test"

function signedRequest(nonce: string, cookie = "moc.session=opaque", input: { method?: "GET" | "POST"; path?: string; body?: string } = {}): Request {
  const signed = { method: input.method ?? "GET", path: input.path ?? "/api/auth/get-session", body: input.body ?? "", origin: trustedOrigin, cookie, timestamp: now, nonce }
  const headers = new Headers(createInternalAuthHeaders(signed, secret))
  if (cookie) headers.set("cookie", cookie)
  if (signed.method === "POST") headers.set("content-type", "application/json")
  return new Request(`https://neon.example.test${signed.path}`, { method: signed.method, headers, ...(signed.method === "POST" ? { body: signed.body } : {}) })
}

describe("Neon auth Function boundary", () => {
  it("accepts a valid signed API request and passes only the verified origin and cookie to Better Auth", async () => {
    const handled: Request[] = []
    const handler = createAuthFunctionHandler({
      secret,
      trustedOrigins: [trustedOrigin],
      now: () => now,
      claimNonce: async () => true,
      handleAuth: async (request) => {
        handled.push(request)
        return Response.json({ session: null, user: null })
      },
    })

    const response = await handler(signedRequest("nonce_12345678901234567890"))

    expect(response.status).toBe(200)
    expect(await response.json()).toEqual({ session: null, user: null })
    expect(handled[0]?.headers.get("origin")).toBe(trustedOrigin)
    expect(handled[0]?.headers.get("cookie")).toBe("moc.session=opaque")
  })

  it("rejects forged signatures and replayed nonces before auth dispatch", async () => {
    let dispatches = 0
    let nonceClaims = 0
    const handler = createAuthFunctionHandler({
      secret,
      trustedOrigins: [trustedOrigin],
      now: () => now,
      claimNonce: async () => { nonceClaims += 1; return nonceClaims === 1 },
      handleAuth: async () => { dispatches += 1; return Response.json({ ok: true }) },
    })
    const forged = signedRequest("nonce_abcdefghijklmno123456");
    forged.headers.set("x-moc-auth-signature", "00".repeat(32))

    expect((await handler(forged)).status).toBe(401)
    const signed = signedRequest("nonce_abcdefghijklmno123456")
    expect((await handler(signed)).status).toBe(200)
    expect((await handler(signedRequest("nonce_abcdefghijklmno123456"))).status).toBe(409)
    expect(dispatches).toBe(1)
  })

  it("rejects all legacy password and signup endpoints before dispatch", async () => {
    const handler = createAuthFunctionHandler({ secret, trustedOrigins: [trustedOrigin], now: () => now, claimNonce: async () => true, handleAuth: async () => { throw new Error("Must not dispatch") } })
    for (const path of ["sign-up/email", "sign-in/email", "request-password-reset", "send-verification-email", "verify-email", "reset-password/opaque", "change-password"]) {
      expect((await handler(signedRequest("legacy_nonce_123456789012345", "", { method: "POST", path: `/api/auth/${path}`, body: "{}" }))).status).toBe(404)
    }
  })

  it("denies an old session when workspace membership has been removed", async () => {
    const handler = createAuthFunctionHandler({ secret, trustedOrigins: [trustedOrigin], now: () => now, claimNonce: async () => true,
      handleAuth: async () => Response.json({ session: { id: "session" }, user: { id: "user" } }), hasMembership: async () => false, admitUser: async () => false })
    const response = await handler(signedRequest("removed_nonce_123456789012345"))
    expect(await response.json()).toBeNull()
  })

  it("keeps admitted sessions and rejects callback method and forged social payloads", async () => {
    const handler = createAuthFunctionHandler({ secret, trustedOrigins: [trustedOrigin], now: () => now, claimNonce: async () => true,
      handleAuth: async () => Response.json({ session: { id: "session" }, user: { id: "user" } }), hasMembership: async () => true, admitUser: async () => false })
    const response = await handler(signedRequest("member_nonce_123456789012345"))
    expect(await response.json()).toMatchObject({ user: { id: "user" } })
    expect((await handler(signedRequest("method_nonce_123456789012345", "", { method: "POST", path: "/api/auth/callback/google", body: "{}" }))).status).toBe(405)
    expect((await handler(signedRequest("social_nonce_123456789012345", "", { method: "POST", path: "/api/auth/sign-in/social", body: '{"provider":"github"}' }))).status).toBe(400)
  })

  it("admits invitations for the authenticated identity before checking membership", async () => {
    const calls: string[] = []
    const handler = createAuthFunctionHandler({ secret, trustedOrigins: [trustedOrigin], now: () => now, claimNonce: async () => true,
      handleAuth: async () => Response.json({ session: { id: "existing" }, user: { id: "verified-user", email: "ignored@example.test" } }),
      admitUser: async (userId) => { calls.push(`admit:${userId}`); return true },
      hasMembership: async (userId) => { calls.push(`membership:${userId}`); return true },
    })
    const response = await handler(signedRequest("existing_nonce_123456789012345"))
    expect(await response.json()).toMatchObject({ session: { id: "existing" } })
    expect(calls).toEqual(["admit:verified-user", "membership:verified-user"])
  })
})

const databaseUrl = process.env.MOC_TEST_DATABASE_URL
if (databaseUrl) process.env.DATABASE_URL = databaseUrl

describe.skipIf(!databaseUrl)("Neon auth nonce database integration", () => {
  it("claims each signed nonce once through the worker role", async () => {
    const nonce = `auth-integration-${randomUUID()}`
    const timestamp = Date.now()
    const signed = {
      method: "GET",
      path: "/api/auth/get-session",
      body: "",
      origin: trustedOrigin,
      cookie: "",
      timestamp,
      nonce,
    }
    const headers = new Headers(createInternalAuthHeaders(signed, secret))
    const request = () => new Request(`https://neon.example.test${signed.path}`, { headers })
    const handler = createAuthFunctionHandler({
      secret,
      trustedOrigins: [trustedOrigin],
      now: () => timestamp,
      handleAuth: async () => Response.json({ user: null, session: null }),
    })

    try {
      expect((await handler(request())).status).toBe(200)
      expect((await handler(request())).status).toBe(409)
    } finally {
      await queryRows("DELETE FROM moc_auth.internal_request_nonce WHERE nonce = $1", [nonce])
    }
  })
})
