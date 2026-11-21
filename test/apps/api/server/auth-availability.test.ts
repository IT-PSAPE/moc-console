import { afterEach, beforeEach, expect, test, vi } from "vitest"
import type { ApiRequest, ApiResponse } from "../../../../apps/api/server/http.js"
import type { ApiHandler } from "../../../../apps/api/server/route-dispatch.js"
import { runWithSqlFixture, setSqlFixture } from "./sql-fixture.js"

const { default: notifications } = await import("../../../../apps/api/api/notifications/[...path].js")
const { default: platform } = await import("../../../../apps/api/api/platform/[capability].js")
const { default: storage } = await import("../../../../apps/api/api/storage/[...path].js")
const { default: telegram } = await import("../../../../apps/api/api/telegram/[action].js")
const { default: youtube } = await import("../../../../apps/api/api/youtube/[...path].js")
const { default: zoom } = await import("../../../../apps/api/api/zoom/[...path].js")

const origin = "https://console.example.test"
const authUrl = "http://127.0.0.1:6530"
const id = "550e8400-e29b-41d4-a716-446655440000"
const headers = { origin, cookie: "session=fixture", "x-moc-workspace": id }
const unavailable = "Authentication service is temporarily unavailable. Please try again."

function captureResponse(): { response: ApiResponse; read: () => { status: number; body: unknown } } {
  let body: unknown
  const response: ApiResponse = {
    statusCode: 200,
    status(code) { response.statusCode = code; return response },
    setHeader() {},
    json(value) { body = value },
    end(value) { body = typeof value === "string" ? JSON.parse(value) as unknown : value },
  }
  return { response, read: () => ({ status: response.statusCode ?? 200, body }) }
}

type AuthCase = {
  route: ApiHandler
  request: ApiRequest & { url: string }
  outage?: object
  expired?: object
}

const storageCase = {
  route: storage,
  outage: { error: { code: "auth_unavailable", message: unavailable }, requestId: expect.any(String) },
  expired: { error: { code: "unauthenticated", message: "Sign in required" }, requestId: expect.any(String) },
}
const internalEvents = ["entity-changed", "meeting-created", "meeting-updated", "stream-created", "stream-updated"]
const oauthActions = ["start", "exchange", "revoke", "refresh"]
const oauthRoutes = [["youtube", youtube], ["zoom", zoom]] as const
const authCases: AuthCase[] = [
  ...internalEvents.map((event) => ({
    route: notifications,
    request: { method: "POST", url: `/api/notifications/internal/${event}`, query: { path: ["internal", event] } },
  })),
  { route: notifications, request: { method: "POST", url: "/api/notifications/assignment", query: { path: "assignment" } }, expired: { error: "Invalid session" } },
  { route: platform, request: { method: "POST", url: "/api/platform/equipment", query: { capability: "equipment" }, body: { operation: "list" } },
    outage: { error: { code: "auth_unavailable", message: unavailable }, requestId: expect.any(String) },
    expired: { error: { code: "unauthenticated", message: "Sign in required" }, requestId: expect.any(String) } },
  { route: telegram, request: { method: "GET", url: "/api/telegram/scheduled-messages", query: { action: "scheduled-messages", workspaceId: id } }, expired: { error: "Invalid session" } },
  { ...storageCase, request: { method: "POST", url: "/api/storage/uploads" } },
  { ...storageCase, request: { method: "GET", url: `/api/storage/uploads/${id}` } },
  { ...storageCase, request: { method: "DELETE", url: "/api/storage/objects/avatars" } },
  { route: youtube, request: { method: "GET", url: "/api/youtube/v3/moc-records" } },
  { route: zoom, request: { method: "GET", url: "/api/zoom/v2/moc-records" } },
  ...oauthRoutes.flatMap(([provider, route]) =>
    oauthActions.map((action) => ({
      route,
      request: { method: "POST", url: `/api/${provider}/oauth/${action}` },
      outage: { error: unavailable, ...(action !== "refresh" && { code: "service_unavailable" }) },
    }))),
]

beforeEach(() => {
  vi.stubEnv("ALLOWED_ORIGINS", origin)
  vi.stubEnv("MOC_CONSOLE_ORIGIN", origin)
  vi.stubEnv("MOC_AUTH_TRUSTED_ORIGINS", origin)
  vi.stubEnv("NEON_AUTH_FUNCTION_URL", authUrl)
  vi.stubEnv("MOC_AUTH_SERVICE_SECRET", "auth-availability-fixture")
  vi.spyOn(console, "info").mockImplementation(() => undefined)
  vi.spyOn(console, "error").mockImplementation(() => undefined)
})

afterEach(() => {
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

test.each(authCases)("$request.url distinguishes auth outages from expired sessions", async ({
  route, request, outage = { error: unavailable }, expired = { error: "Unauthorized" },
}) => {
  await runWithSqlFixture(async () => {
    const queryRows = vi.fn(async () => [])
    setSqlFixture({ queryRows })
    const fetchSession = vi.fn()
      .mockResolvedValueOnce(Response.json({ error: "Private auth dependency error" }, { status: 503 }))
      .mockResolvedValueOnce(Response.json(null, { status: 401 }))
    vi.stubGlobal("fetch", fetchSession)
    const unavailableResponse = captureResponse()
    await route({ ...request, headers }, unavailableResponse.response)
    expect(unavailableResponse.read()).toEqual({ status: 503, body: outage })

    const expiredResponse = captureResponse()
    await route({ ...request, headers }, expiredResponse.response)
    expect(expiredResponse.read()).toEqual({ status: 401, body: expired })
    expect(fetchSession.mock.calls.map(([url]) => String(url))).toEqual(Array(2).fill(`${authUrl}/api/auth/get-session`))
    expect(queryRows).not.toHaveBeenCalled()
  })
})

test("the same assignment request succeeds once the session lookup recovers", async () => {
  const fetchSession = vi.fn()
    .mockResolvedValueOnce(Response.json(null, { status: 503 }))
    .mockResolvedValueOnce(Response.json({ session: { id: "fixture" }, user: { id, email: "member@example.test" } }))
  vi.stubGlobal("fetch", fetchSession)
  const request: ApiRequest = {
    method: "POST",
    url: "/api/notifications/assignment",
    query: { path: "assignment" },
    headers,
    body: { kind: "checklist_item", parentId: id, userId: id },
  }
  const outage = captureResponse()
  await notifications(request, outage.response)
  expect(outage.read()).toEqual({ status: 503, body: { error: unavailable } })

  const recovered = captureResponse()
  await notifications(request, recovered.response)
  expect(recovered.read()).toEqual({ status: 200, body: { ok: true, skipped: "self" } })
})
