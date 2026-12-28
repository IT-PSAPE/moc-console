import { describe, expect, test, vi } from "vitest"
import type { QueryResultRow } from "pg"
import { runWithSqlFixture, setSqlFixture } from "../sql-fixture.js"
import type { ApiRequest, ApiResponse } from "../../../../../apps/api/server/http"

const lookUpAuthSession = vi.hoisted(() => vi.fn())
vi.mock("../../../../../packages/backend/src/auth/session.js", () => ({ lookUpAuthSession }))

const { handleStorageRequest } = await import("../../../../../apps/api/server/storage/handler")
const objectOwner = "22222222-2222-4222-8222-222222222222"

function setStorageSqlFixture({ linkedToBroadcast = false, contentType = "image/png" } = {}): { sql: string; values: readonly unknown[] }[] {
  const queries: { sql: string; values: readonly unknown[] }[] = []
  const query = async (sql: string, values: readonly unknown[]): Promise<QueryResultRow[]> => {
    queries.push({ sql, values })
    if (sql.includes("FROM moc_private.storage_objects object")) {
      return [{
        content_type: contentType,
        byte_size: 3,
        sha256: "a".repeat(64),
        owner_user_id: objectOwner,
        workspace_id: "33333333-3333-4333-8333-333333333333",
        public_broadcast_item: linkedToBroadcast,
        shares_profile_workspace: false,
        is_workspace_member: false,
      }]
    }
    return []
  }
  setSqlFixture({ queryRows: query, queryActor: query })
  return queries
}

const mediaReader = {
  getStorageObject: async () => ({ Body: null }),
  headStorageObject: async () => ({ ContentLength: 3, ETag: "\"etag\"", LastModified: new Date("2026-10-04T00:00:00.000Z") }),
}

const workspaceId = "33333333-3333-4333-8333-333333333333"
const userId = "44444444-4444-4444-8444-444444444444"
const quoteImagePath = "moc-uploads/workspace/owner/daily-quote-images/field.png"

async function withStorageSession(work: () => Promise<void>): Promise<void> {
  vi.stubEnv("ALLOWED_ORIGINS", "https://console.example.test")
  vi.stubEnv("MOC_CONSOLE_ORIGIN", "https://console.example.test")
  vi.stubEnv("MOC_AUTH_TRUSTED_ORIGINS", "https://console.example.test")
  vi.stubEnv("SUPABASE_STORAGE_S3_ENDPOINT", "http://127.0.0.1:1")
  vi.stubEnv("SUPABASE_STORAGE_S3_REGION", "us-east-1")
  vi.stubEnv("AWS_ACCESS_KEY_ID", "storage-test-id")
  vi.stubEnv("AWS_SECRET_ACCESS_KEY", "storage-test-secret")
  lookUpAuthSession.mockImplementation(async () => Response.json({ session: { id: "session" }, user: { id: userId, email: "viewer@example.test" } }))
  try {
    await runWithSqlFixture(work)
  } finally {
    vi.unstubAllEnvs()
    lookUpAuthSession.mockReset()
  }
}

function responseCapture() {
  const headers = new Map<string, string | string[]>()
  let status = 200
  let body: unknown
  let ended = false
  const response = {
    status(code: number) { status = code; return this },
    json(value: unknown) { body = value },
    setHeader(name: string, value: string | string[]) { headers.set(name, value) },
    end() { ended = true },
    write() { return true },
    once() { return this },
    get statusCode() { return status },
    set statusCode(code: number) { status = code },
  }
  return { response: response as unknown as ApiResponse & { statusCode: number; write: (chunk: Uint8Array) => boolean; once: (event: "drain", listener: () => void) => unknown; end: () => void }, headers, get status() { return status }, get body() { return body }, get ended() { return ended } }
}

describe("storage media handler authorization", () => {
  test.each([
    { method: "POST", url: "/api/storage/uploads" },
    { method: "GET", url: "/api/storage/uploads/22222222-2222-4222-8222-222222222222" },
    { method: "DELETE", url: "/api/storage/objects/avatars" },
  ])("returns a sign-in-required response for unauthenticated $method $url", async ({ method, url }) => {
    const savedOrigins = process.env.ALLOWED_ORIGINS
    process.env.ALLOWED_ORIGINS = "https://console.example.test"
    try {
      const target = responseCapture()
      await handleStorageRequest({ method, url, headers: { origin: "https://console.example.test" } } as ApiRequest & AsyncIterable<Uint8Array | string>, target.response, mediaReader)
      expect(target.status).toBe(401)
      expect(target.body).toMatchObject({ error: { code: "unauthenticated", message: "Sign in required" } })
    } finally {
      if (savedOrigins === undefined) delete process.env.ALLOWED_ORIGINS
      else process.env.ALLOWED_ORIGINS = savedOrigins
    }
  })

  test("rejects a foreign origin on cookie-authenticated mutation routes before authentication", async () => {
    const savedOrigins = process.env.ALLOWED_ORIGINS
    process.env.ALLOWED_ORIGINS = "https://console.example.test"
    try {
      const target = responseCapture()
      await handleStorageRequest({ method: "POST", url: "/api/storage/uploads", headers: { origin: "https://attacker.example.test" } } as ApiRequest & AsyncIterable<Uint8Array | string>, target.response, mediaReader)

      expect(target.status).toBe(403)
      expect((target.body as { error: { code: string } }).error.code).toBe("forbidden_origin")
    } finally {
      if (savedOrigins === undefined) delete process.env.ALLOWED_ORIGINS
      else process.env.ALLOWED_ORIGINS = savedOrigins
    }
  })

  test("supports an allowed upload preflight with the binary upload headers", async () => {
    const savedOrigins = process.env.ALLOWED_ORIGINS
    process.env.ALLOWED_ORIGINS = "https://console.example.test"
    try {
      const target = responseCapture()
      await handleStorageRequest({
        method: "OPTIONS",
        url: "/api/storage/uploads/example/chunks/0",
        headers: { origin: "https://console.example.test", "access-control-request-method": "PUT" },
      } as ApiRequest & AsyncIterable<Uint8Array | string>, target.response, mediaReader)

      expect(target.status).toBe(204)
      expect(target.headers.get("Access-Control-Allow-Origin")).toBe("https://console.example.test")
      expect(target.headers.get("Access-Control-Allow-Headers")).toContain("content-type")
      expect(target.headers.get("Access-Control-Allow-Headers")).toContain("x-moc-workspace")
    } finally {
      if (savedOrigins === undefined) delete process.env.ALLOWED_ORIGINS
      else process.env.ALLOWED_ORIGINS = savedOrigins
    }
  })

  test("checks quote-management permission rather than general create permission for image uploads", async () => {
    await withStorageSession(async () => {
      let canManage = false
      const query = vi.fn(async (sql: string, values: readonly unknown[]): Promise<QueryResultRow[]> => {
        if (sql.includes("moc_private.storage_upload_write_allowed")) return [{ allowed: values[2] === "quote-image" && canManage }]
        return []
      })
      setSqlFixture({ queryRows: query })
      const request = {
        method: "POST",
        url: "/api/storage/uploads",
        headers: { cookie: "session=test", origin: "https://console.example.test", "x-moc-workspace": workspaceId },
        body: { workspaceId, purpose: "quote-image", size: 32, contentType: "image/webp", fileName: "field.webp" },
      } as ApiRequest & AsyncIterable<Uint8Array | string>
      const denied = responseCapture()
      await handleStorageRequest(request, denied.response, mediaReader)
      expect(denied.status).toBe(403)
      expect(query).not.toHaveBeenCalledWith(expect.stringContaining("INSERT INTO moc_private.storage_uploads"), expect.anything())

      canManage = true
      const allowed = responseCapture()
      await handleStorageRequest(request, allowed.response, mediaReader)
      expect(allowed.status).toBe(201)
      expect(allowed.body).toMatchObject({ bucket: "media", path: expect.stringContaining(`${workspaceId}/${userId}/daily-quote-images/`) })
    })
  })

  test("keeps an existing workspace upload scoped to its recorded workspace", async () => {
    await withStorageSession(async () => {
      const query = vi.fn(async (sql: string): Promise<QueryResultRow[]> => {
        if (sql.includes("SELECT workspace_id FROM moc_private.storage_uploads")) return [{ workspace_id: workspaceId }]
        return []
      })
      setSqlFixture({ queryRows: query })
      const target = responseCapture()
      await handleStorageRequest({
        method: "POST",
        url: "/api/storage/uploads/22222222-2222-4222-8222-222222222222/finalize",
        headers: { cookie: "session=test", origin: "https://console.example.test", "x-moc-workspace": "11111111-1111-4111-8111-111111111111" },
      } as ApiRequest & AsyncIterable<Uint8Array | string>, target.response, mediaReader)

      expect(target.status).toBe(404)
      expect(target.body).toMatchObject({ error: { code: "not_found" } })
      expect(query).toHaveBeenCalledTimes(1)
    })
  })

  test("blocks deletion while a quote references the image", async () => {
    await withStorageSession(async () => {
      const query = vi.fn(async (sql: string): Promise<QueryResultRow[]> => {
        if (sql.includes("r.can_manage_roles = true")) return [{ allowed: true }]
        if (sql.includes("FROM moc_private.storage_objects")) return [{ object_path: quoteImagePath, purpose: "quote-image", byte_size: 3 }]
        if (sql.includes("FROM public.daily_quotes")) return [{ "?column?": 1 }]
        return []
      })
      setSqlFixture({ queryRows: query })
      const target = responseCapture()
      await handleStorageRequest({
        method: "DELETE",
        url: "/api/storage/objects/media",
        headers: { cookie: "session=test", origin: "https://console.example.test", "x-moc-workspace": workspaceId },
        body: { workspaceId, purpose: "quote-image", paths: [quoteImagePath] },
      } as ApiRequest & AsyncIterable<Uint8Array | string>, target.response, mediaReader)

      expect(target.status).toBe(409)
      expect(query).toHaveBeenCalledWith(expect.stringContaining("FOR UPDATE"), expect.anything())
      expect(query).toHaveBeenCalledWith(expect.stringContaining("FROM public.daily_quotes"), [workspaceId, [quoteImagePath]])
      expect(query).not.toHaveBeenCalledWith(expect.stringContaining("DELETE FROM moc_private.storage_objects"), expect.anything())
    })
  })

  test.each(["broadcast-audio", "broadcast-video"])("blocks deletion of attached %s before deleting its bytes", async (purpose) => {
    await withStorageSession(async () => {
      const path = "moc-uploads/workspace/owner/broadcast-media/published"
      const query = vi.fn(async (sql: string): Promise<QueryResultRow[]> => {
        if (sql.includes("r.can_delete = true")) return [{ allowed: true }]
        if (sql.includes("FROM moc_private.storage_objects")) return [{ object_path: path }]
        if (sql.includes("FROM public.broadcast_items")) return [{ "?column?": 1 }]
        return []
      })
      setSqlFixture({ queryRows: query })
      const target = responseCapture()
      await handleStorageRequest({
        method: "DELETE",
        url: "/api/storage/objects/broadcast-media",
        headers: { cookie: "session=test", origin: "https://console.example.test", "x-moc-workspace": workspaceId },
        body: { workspaceId, purpose, paths: [path] },
      } as ApiRequest & AsyncIterable<Uint8Array | string>, target.response, mediaReader)

      expect(target.status).toBe(409)
      expect(target.body).toMatchObject({ error: { code: "conflict", message: "This media is still attached to a broadcast" } })
      const lock = query.mock.calls.findIndex(([sql]) => sql.includes('ORDER BY object_path COLLATE "C" FOR UPDATE'))
      const reference = query.mock.calls.findIndex(([sql]) => sql.includes("FROM public.broadcast_items"))
      expect(lock).toBeGreaterThanOrEqual(0)
      expect(reference).toBeGreaterThan(lock)
      expect(query).toHaveBeenCalledWith(expect.stringContaining("FROM public.broadcast_items"), ["broadcast-media", [path]])
      expect(query).not.toHaveBeenCalledWith(expect.stringContaining("DELETE FROM moc_private.storage_objects"), expect.anything())
    })
  })

  test("serves a private quote image to a workspace member through a same-origin media URL", async () => {
    await withStorageSession(async () => {
      const query = async (sql: string, values: readonly unknown[]): Promise<QueryResultRow[]> => {
        if (!sql.includes("FROM moc_private.storage_objects object")) return []
        return [{
          content_type: "image/png", byte_size: 3, sha256: "a".repeat(64),
          owner_user_id: objectOwner, workspace_id: workspaceId,
          public_broadcast_item: false, shares_profile_workspace: false, is_workspace_member: values[2] === userId,
        }]
      }
      setSqlFixture({ queryRows: query })
      const target = responseCapture()
      const request = { method: "HEAD", url: `/api/storage/media/${quoteImagePath}`, headers: { cookie: "session=test" } } as ApiRequest & AsyncIterable<Uint8Array | string>
      await handleStorageRequest(request, target.response, mediaReader)
      expect(target.status).toBe(200)
      expect(target.headers.get("Cache-Control")).toBe("private, no-store")

      const anonymous = responseCapture()
      await handleStorageRequest({ ...request, headers: {} }, anonymous.response, mediaReader)
      expect(anonymous.status).toBe(404)
    })
  })

  test("does not serve an unlinked private avatar to an anonymous caller", async () => {
    await runWithSqlFixture(async () => {
      const queries = setStorageSqlFixture()
      const target = responseCapture()

      await handleStorageRequest({ method: "HEAD", url: "/api/storage/avatars/profile/avatar.png", headers: {} } as ApiRequest & AsyncIterable<Uint8Array | string>, target.response, mediaReader)

      expect(target.status).toBe(404)
      expect((target.body as { error: { code: string } }).error.code).toBe("not_found")
      expect(queries.some(({ sql }) => sql.includes("FROM public.broadcast_items item"))).toBe(true)
      expect(target.headers.get("Location")).toBeUndefined()
    })
  })

  test.each([
    ["media/object.mp4", "video/mp4", true, 200],
    ["media/captions.vtt", "text/vtt", true, 200],
    ["media/unattached.vtt", "text/vtt", false, 404],
  ])("authorizes anonymous HEAD for %s using the exact object reference", async (path, contentType, linkedToBroadcast, status) => {
    await runWithSqlFixture(async () => {
      const queries = setStorageSqlFixture({ linkedToBroadcast, contentType })
      const target = responseCapture()

      await handleStorageRequest({ method: "HEAD", url: `/api/storage/broadcast-media/${path}`, headers: {} } as ApiRequest & AsyncIterable<Uint8Array | string>, target.response, mediaReader)

      expect(target.status).toBe(status)
      const authorization = queries.find(({ sql }) => sql.includes("FROM public.broadcast_items item"))
      expect(authorization?.values).toEqual(["broadcast-media", path, null, null])
      expect(authorization?.sql).toMatch(/item\.storage_bucket\s*=\s*object\.bucket AND item\.storage_path\s*=\s*object\.object_path/)
      expect(authorization?.sql).toMatch(/object\.bucket\s*=\s*'broadcast-media' AND item\.captions_path\s*=\s*object\.object_path/)
      if (linkedToBroadcast) {
        expect(target.ended).toBe(true)
        expect(target.headers.get("Content-Type")).toBe(contentType)
        expect(target.headers.get("Cache-Control")).toBe("public, max-age=3600")
      } else {
        expect(target.body).toMatchObject({ error: { code: "not_found" } })
      }
    })
  })
})
