import { describe, expect, test as runnerTest, vi } from "vitest"
import type { QueryResultRow } from "pg"
import type { ApiRequest, ApiResponse } from "../../../../apps/api/server/http"
import { runWithSqlFixture, setSqlFixture as setSql } from "./sql-fixture.js"

type Revision = { revision: string; change_type: "changed" | "deleted"; created_at: string }
let oldestRevision = "5"
let latestRevision = "6"
let replay: Revision[] = []
const queries: string[] = []
const withinLimit = { allowed: true, limit_value: 600, remaining: 599, retry_after_seconds: 0 }
function setSqlFixture({ queryRows, limit = withinLimit }: { queryRows: (sql: string) => Promise<QueryResultRow[]>; limit?: QueryResultRow }): void {
  setSql({ queryRows: async (sql) => sql.includes("api_rate_limit_windows") ? [limit] : queryRows(sql) })
}
function test(name: string, body: () => Promise<void>): void {
  runnerTest(name, () => runWithSqlFixture(body))
}

const { default: handler } = await import("../../../../apps/api/api/public/broadcasts/[id]/events")

function createResponse() {
  const frames: string[] = []
  let closeListener = () => undefined
  let ended = false
  const statuses: number[] = []
  const response = {
    status(code: number) { statuses.push(code); return this },
    json() {},
    setHeader() {},
    flushHeaders() {},
    on(_event: "close", listener: () => void) { closeListener = listener },
    write(frame: string) {
      frames.push(frame)
      if (frame.includes("event: ")) closeListener()
      return true
    },
    end() { ended = true },
  }
  return { frames, statuses, response: response as unknown as ApiResponse & { write: (frame: string) => boolean; on: (event: "close", listener: () => void) => void; flushHeaders: () => void; writableEnded?: boolean; end: () => void }, close() { closeListener() }, get ended() { return ended } }
}

describe("public broadcast event stream", () => {
  test("replays committed changes after the caller's cursor", async () => {
    oldestRevision = "5"
    latestRevision = "6"
    replay = [{ revision: "6", change_type: "changed", created_at: "2026-10-04T10:00:00.000Z" }]
    queries.length = 0
    const target = createResponse()
    const request: ApiRequest = { method: "GET", query: { id: "33333333-3333-4333-8333-333333333333", after: "1" }, headers: { "Last-Event-ID": "5" } }

    setSqlFixture({ queryRows: async (sql) => {
      queries.push(sql)
      if (sql.includes("SELECT min(revision)")) return [{ oldest: oldestRevision, latest: latestRevision, latest_type: "changed", present: true } as QueryResultRow]
      return replay as unknown as QueryResultRow[]
    } })

    await handler(request, target.response)

    expect(target.frames).toEqual(['id: 6\nevent: changed\ndata: {"revision":"6","type":"changed"}\n\n'])
    expect(queries.some((sql) => sql.includes("created_at >= now() - interval '24 hours'") && sql.includes("revision > $2::bigint"))).toBe(true)
    expect(target.ended).toBe(true)
  })

  test("sends a reset marker when the replay cursor predates retained history", async () => {
    oldestRevision = "8"
    latestRevision = "9"
    replay = []
    const target = createResponse()
    const request: ApiRequest = { method: "GET", query: { id: "33333333-3333-4333-8333-333333333333" }, headers: { "Last-Event-ID": "1" } }

    setSqlFixture({ queryRows: async (sql) => {
      queries.push(sql)
      if (sql.includes("SELECT min(revision)")) return [{ oldest: oldestRevision, latest: latestRevision, latest_type: "changed", present: true } as QueryResultRow]
      return []
    } })

    await handler(request, target.response)

    expect(target.frames[0]).toBe('id: 9\nevent: reset\ndata: {"revision":"9","type":"reset"}\n\n')
    expect(target.ended).toBe(true)
  })

  test("skips the reset when the snapshot cursor matches the durable revision after history is pruned", async () => {
    const target = createResponse()
    const request: ApiRequest = { method: "GET", query: { id: "33333333-3333-4333-8333-333333333333", after: "9" } }
    setSqlFixture({ queryRows: async (sql) => {
      if (sql.includes("SELECT min(revision)")) return [{ oldest: null, latest: "9", latest_type: null, present: true }]
      target.close()
      return []
    } })

    await handler(request, target.response)
    expect(target.frames).toEqual([])
    expect(target.ended).toBe(true)
  })

  test("tells the caller a broadcast does not exist instead of holding the connection open", async () => {
    const target = createResponse()
    setSqlFixture({ queryRows: async () => [{ oldest: null, latest: null, latest_type: null, present: false }] })
    await handler({ method: "GET", query: { id: "33333333-3333-4333-8333-333333333333" } }, target.response)
    expect(target.statuses).toEqual([404])
    expect(target.frames).toEqual([])
  })

  test("still replays the deletion of a broadcast that is gone", async () => {
    const target = createResponse()
    setSqlFixture({ queryRows: async () => [{ oldest: "3", latest: "3", latest_type: "deleted", present: false }] })
    await handler({ method: "GET", query: { id: "33333333-3333-4333-8333-333333333333" } }, target.response)
    expect(target.frames[0]).toContain("event: deleted")
  })

  test("refuses a caller who opens too many streams before reading any broadcast", async () => {
    const target = createResponse()
    const queryRows = vi.fn(async () => [])
    setSqlFixture({ queryRows, limit: { allowed: false, limit_value: 600, remaining: 0, retry_after_seconds: 12 } })
    await handler({ method: "GET", query: { id: "33333333-3333-4333-8333-333333333333" } }, target.response)
    expect(target.statuses).toEqual([429])
    expect(queryRows).not.toHaveBeenCalled()
  })
})
