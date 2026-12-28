import type { PoolClient } from "pg"
import { setTimeout as sleep } from "node:timers/promises"
import { withActor } from "@moc/backend/database"
import { applyCors } from "../../../../server/cors.js"
import { guardPublicOperation } from "../../../../server/platform/rate-limit.js"
import { headerValue, type ApiRequest, type ApiResponse } from "../../../../server/http.js"

type StreamResponse = ApiResponse & {
  write: (chunk: string) => boolean
  on: (event: "close", listener: () => void) => void
  flushHeaders?: () => void
  writableEnded?: boolean
}

type RevisionRow = { revision: string; change_type: "changed" | "deleted" }
type CursorRow = { oldest: string | null; latest: string | null; latest_type: "changed" | "deleted" | null; present: boolean }

const HEARTBEAT_MS = 15_000
const MAX_LIFETIME_MS = 55_000
const POLL_MS = 1_000

function header(request: ApiRequest, name: string): string | null {
  return headerValue(request.headers, name)
}

function requestedAfter(request: ApiRequest): string | null {
  const fromHeader = header(request, "last-event-id")
  const fromQuery = typeof request.query?.after === "string" ? request.query.after : null
  const candidate = fromHeader ?? fromQuery
  return candidate && /^\d{1,19}$/.test(candidate) && BigInt(candidate) <= 9223372036854775807n ? candidate : null
}

async function query<Row extends import("pg").QueryResultRow>(sql: string, values: readonly unknown[]): Promise<Row[]> {
  return withActor({ userId: null, workspaceId: null, role: "moc_public" }, async (client: PoolClient) => {
    const result = await client.query<Row>(sql, [...values])
    return result.rows
  })
}

function eventFrame(event: "changed" | "deleted" | "reset", revision: string): string {
  return `id: ${revision}\nevent: ${event}\ndata: ${JSON.stringify({ revision, type: event })}\n\n`
}

export default async function handler(request: ApiRequest, response: StreamResponse): Promise<void> {
  if (applyCors(request, response)) return
  const broadcastId = request.query?.id
  if (request.method !== "GET") {
    response.status(405).json({ error: { code: "method_not_allowed", message: "Method not allowed" } })
    return
  }
  if (typeof broadcastId !== "string" || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(broadcastId)) {
    response.status(400).json({ error: { code: "invalid_input", message: "Invalid broadcast id" } })
    return
  }

  if (!await guardPublicOperation(request, response, "broadcasts", "events")) return

  const lifecycle = new AbortController()
  function canWrite(): boolean { return !lifecycle.signal.aborted && !response.writableEnded }
  response.on("close", () => lifecycle.abort())

  const [current] = await query<CursorRow>(
    `SELECT min(revision)::text AS oldest,
       (SELECT revision::text FROM public.broadcast_revision_counters WHERE broadcast_id = $1) AS latest,
       (SELECT change_type FROM public.broadcast_revisions WHERE broadcast_id = $1
         ORDER BY revision DESC LIMIT 1) AS latest_type,
       EXISTS (SELECT 1 FROM public.broadcasts WHERE id = $1) AS present
     FROM public.broadcast_revisions WHERE broadcast_id = $1 AND created_at >= now() - interval '24 hours'`,
    [broadcastId],
  )
  if (!canWrite()) return
  // A deleted broadcast still has its last revision to replay; an unknown one has nothing to wait for.
  if (!current?.present && !current?.latest) {
    response.status(404).json({ error: { code: "not_found", message: "Broadcast not found" } })
    return
  }

  response.status(200)
  response.setHeader("Content-Type", "text/event-stream; charset=utf-8")
  response.setHeader("Cache-Control", "no-cache, no-transform")
  response.setHeader("Connection", "keep-alive")
  response.setHeader("X-Accel-Buffering", "no")
  response.flushHeaders?.()

  const startedAt = Date.now()
  let lastHeartbeatAt = startedAt
  let cursor = requestedAfter(request)

  try {
    const latest = current?.latest ?? "0"
    const earliest = current?.oldest ? BigInt(current.oldest) : BigInt(latest) + 1n
    if (!cursor || BigInt(cursor) > BigInt(latest) || BigInt(cursor) + 1n < earliest) {
      const type = current?.latest_type === "deleted" ? "deleted" : "reset"
      if (!response.write(eventFrame(type, latest)) || type === "deleted") return
      cursor = latest
    }

    while (canWrite() && Date.now() - startedAt < MAX_LIFETIME_MS) {
      const revisions: RevisionRow[] = await query<RevisionRow>(
        `SELECT revision::text, change_type FROM public.broadcast_revisions
         WHERE broadcast_id = $1 AND revision > $2::bigint AND created_at >= now() - interval '24 hours'
         ORDER BY revision ASC LIMIT 100`,
        [broadcastId, cursor],
      )
      for (const revision of revisions) {
        if (!canWrite() || !response.write(eventFrame(revision.change_type, revision.revision)) || revision.change_type === "deleted") return
        cursor = revision.revision
      }

      if (!canWrite()) return
      const now = Date.now()
      if (now - lastHeartbeatAt >= HEARTBEAT_MS) {
        if (!response.write(": heartbeat\n\n")) return
        lastHeartbeatAt = now
      }
      await sleep(POLL_MS, undefined, { signal: lifecycle.signal })
    }
  } catch (error) {
    if (!lifecycle.signal.aborted) throw error
  } finally {
    if (!response.writableEnded) response.end?.()
  }
}
