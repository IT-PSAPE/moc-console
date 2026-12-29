import assert from "node:assert/strict"
import { readFileSync, readdirSync } from "node:fs"
import { fileURLToPath } from "node:url"
import { describe, it } from "vitest"

const VERCEL_FUNCTION_LIMIT = 12

describe("Vercel API function budget", () => {
  it("keeps the API within the deployment plan's function limit", () => {
    const apiDirectory = fileURLToPath(new URL("../../../../apps/api/api", import.meta.url))
    const functionFiles = readdirSync(apiDirectory, { recursive: true })
      .filter((path) => typeof path === "string" && path.endsWith(".ts") && !path.endsWith(".test.ts"))

    assert.ok(
      functionFiles.length <= VERCEL_FUNCTION_LIMIT,
      `Expected at most ${VERCEL_FUNCTION_LIMIT} API functions, found ${functionFiles.length}`,
    )
  })

  it("runs beside the Frankfurt database, since each request makes many sequential queries", () => {
    const config = JSON.parse(readFileSync(new URL("../../../../apps/api/vercel.json", import.meta.url), "utf8")) as { regions?: string[] }

    assert.deepEqual(config.regions, ["fra1"])
  })

  it("keeps body parsing disabled for uploads and preserves SSE/media limits", () => {
    const apiDirectory = fileURLToPath(new URL("../../../../apps/api/api", import.meta.url))
    const config = JSON.parse(readFileSync(new URL("../../../../apps/api/vercel.json", import.meta.url), "utf8")) as {
      crons?: unknown[]
      functions?: Record<string, { maxDuration?: number }>
      rewrites?: Array<{ source: string; destination: string }>
    }
    const storageEntrypoint = readFileSync(`${apiDirectory}/storage/[...path].ts`, "utf8")

    assert.match(storageEntrypoint, /bodyParser:\s*false/)
    assert.equal(config.functions?.["api/storage/[...path].ts"]?.maxDuration, 60)
    assert.equal(config.functions?.["api/public/broadcasts/[id]/events.ts"]?.maxDuration, 60)
    assert.equal(config.functions?.["api/youtube/[...path].ts"]?.maxDuration, 60)
    assert.equal(config.functions?.["api/zoom/[...path].ts"]?.maxDuration, 60)
    assert.equal(config.crons, undefined)
    assert.match(readFileSync(`${apiDirectory}/notifications/[kind].ts`, "utf8"), /notifications\/router/)
    assert.ok(config.rewrites?.some(({ source, destination }) =>
      source === "/api/notifications/internal/([a-z-]+)" && destination === "/api/notifications/internal?notificationEvent=$1"))
    for (const [provider, actions] of [["youtube", "start|exchange|refresh|revoke"], ["zoom", "start|exchange|refresh|revoke|webhook"]]) {
      assert.ok(config.rewrites?.some(({ source, destination }) => source === `/api/${provider}/oauth/(${actions})` && destination === `/api/${provider}/_oauth?oauthAction=$1`))
    }
    assert.ok(config.rewrites?.some(({ source, destination }) => source === "/api/youtube/v3/(.*)" && destination === "/api/youtube/_proxy?rewrittenPath=$1"))
    assert.ok(config.rewrites?.some(({ source, destination }) => source === "/api/zoom/v2/(.*)" && destination === "/api/zoom/_proxy?rewrittenPath=$1"))
  })
})
