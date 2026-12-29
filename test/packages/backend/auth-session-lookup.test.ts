import { createRequire } from "node:module"
import { pathToFileURL } from "node:url"
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest"
import { getAuth, handleAuthRequest } from "../../../packages/backend/src/auth/index"
import { dispatchAuth, lookUpAuthSession } from "../../../packages/backend/src/auth/session"

const queries = vi.hoisted((): string[] => [])
vi.mock("pg", () => ({
  Pool: class {
    async query(sql: string) { queries.push(sql); return { rows: [] } }
    async connect() {
      return { query: async (sql: string) => { queries.push(sql); return { rows: [], rowCount: 0, command: "SELECT" } }, release() {} }
    }
  },
}))

const origin = "https://console.example.test"

function sessionRequest(): Request {
  return new Request(`${origin}/api/auth/get-session`, { headers: { origin, "x-forwarded-for": "203.0.113.7" } })
}

beforeEach(() => {
  queries.length = 0
  vi.spyOn(console, "error").mockImplementation(() => undefined)
  vi.spyOn(console, "warn").mockImplementation(() => undefined)
  vi.stubEnv("NODE_ENV", "production")
  vi.stubEnv("BETTER_AUTH_SECRET", "local-session-lookup-secret-with-sufficient-entropy")
  vi.stubEnv("MOC_AUTH_PUBLIC_BASE_URL", origin)
  vi.stubEnv("MOC_CONSOLE_ORIGIN", origin)
  vi.stubEnv("MOC_AUTH_TRUSTED_ORIGINS", origin)
  vi.stubEnv("SUPABASE_DATABASE_URL", "postgresql://api:fixture@localhost:1/postgres")
  vi.stubEnv("SUPABASE_AUTH_DATABASE_URL", "postgresql://auth:fixture@localhost:1/postgres")
})

afterEach(() => {
  vi.unstubAllEnvs()
  vi.restoreAllMocks()
})

describe("Better Auth instance", () => {
  test("is reused until its configuration changes", () => {
    const first = getAuth()
    expect(getAuth()).toBe(first)
    vi.stubEnv("BETTER_AUTH_SECRET", "another-local-secret-with-sufficient-entropy-too")
    expect(getAuth()).not.toBe(first)
  })

  test("is replaced after a failure, such as a database that is not migrated yet", async () => {
    const first = getAuth()
    await expect(handleAuthRequest(sessionRequest())).rejects.toThrow("Database schema mismatch")
    expect(getAuth()).not.toBe(first)
  })

  test("never throttles session lookups, however many calls one address makes", async () => {
    // The real options over an in-memory store, so a lookup completes without PostgreSQL.
    const backend = createRequire(new URL("../../../packages/backend/package.json", import.meta.url))
    const load = (name: string) => import(/* @vite-ignore */ pathToFileURL(backend.resolve(name)).href)
    const { betterAuth } = await load("better-auth") as { betterAuth: (options: unknown) => { handler: (request: Request) => Promise<Response> } }
    const { memoryAdapter } = await load("better-auth/adapters/memory") as { memoryAdapter: (tables: Record<string, unknown[]>) => unknown }
    const { options } = getAuth()
    // Production turns the limiter on when the module loads; a test has to ask for it.
    const auth = betterAuth({ ...options, rateLimit: { ...options.rateLimit, enabled: true }, database: memoryAdapter({ user: [], session: [], account: [], verification: [] }) })
    const statuses = new Set<number>()
    for (let call = 0; call < 130; call += 1) statuses.add((await auth.handler(sessionRequest())).status)
    expect([...statuses]).toEqual([200])
  })
})

describe("session lookup", () => {
  const signedIn = async () => Response.json({ session: { id: "s" }, user: { id: "u", emailVerified: true } })

  test("accepts pending invitations when the browser asks for its session", async () => {
    const admit = vi.fn(async () => true)
    await dispatchAuth(sessionRequest(), signedIn, async () => true, admit)
    expect(admit).toHaveBeenCalledExactlyOnceWith("u")
  })

  test("reads no invitation for an API call", async () => {
    vi.spyOn(getAuth(), "handler").mockImplementation(signedIn)
    await lookUpAuthSession(sessionRequest())
    expect(queries.filter((sql) => /invitation|moc_auth\."user"/.test(sql))).toEqual([])
  })
})
