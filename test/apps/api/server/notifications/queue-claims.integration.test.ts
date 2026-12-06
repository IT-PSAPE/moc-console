import { randomUUID } from "node:crypto"
import { Pool, type QueryResultRow } from "pg"
import { afterAll, beforeAll, describe, expect, test, vi } from "vitest"
import { runWithSqlFixture, setSqlFixture } from "../sql-fixture"

const { processDeliveriesForEvent } = await import("../../../../../apps/api/server/notifications/delivery-store")
const { processOutboxEvent } = await import("../../../../../apps/api/server/notifications/outbox")

const databaseUrl = process.env.MOC_TEST_DATABASE_URL
const databaseTarget = databaseUrl ? new URL(databaseUrl) : null
const databaseHost = databaseTarget?.searchParams.get("host") ?? databaseTarget?.hostname ?? ""
const isLocal = databaseHost.startsWith("/") || ["localhost", "127.0.0.1", "[::1]"].includes(databaseHost)
const suite = databaseUrl && isLocal ? describe : describe.skip
const pool = databaseUrl && isLocal ? new Pool({ connectionString: databaseUrl }) : null
const workspaceId = randomUUID()
const chatId = `fixture-chat-${workspaceId}`
type Queue = "notification_deliveries" | "notification_outbox"
type QueueState = { status: string; attempt_count: number; next_attempt_at: Date }

async function runQuery(sql: string, values: readonly unknown[] = []): Promise<QueryResultRow[]> {
  return (await pool!.query(sql, [...values])).rows
}

async function runQueue(queue: Queue, eventKey: string) {
  return queue === "notification_deliveries" ? processDeliveriesForEvent(eventKey) : processOutboxEvent(eventKey)
}

async function scopedRun(queue: Queue, eventKey: string) {
  return runWithSqlFixture(async () => {
    setSqlFixture({ queryRows: runQuery })
    return runQueue(queue, eventKey)
  })
}

async function competingRuns(queue: Queue, eventKey: string) {
  const firstSelected = Promise.withResolvers<void>()
  const bothSelected = Promise.withResolvers<void>()
  const firstFinished = Promise.withResolvers<void>()

  function runWorker(worker: "first" | "second") {
    return runWithSqlFixture(async () => {
      async function query(sql: string, values: readonly unknown[] = []): Promise<QueryResultRow[]> {
        const rows = await runQuery(sql, values)
        if (sql.startsWith(`SELECT id FROM public.${queue}`)) {
          expect(rows).toHaveLength(1)
          if (worker === "first") {
            firstSelected.resolve()
            await bothSelected.promise
          } else {
            bothSelected.resolve()
            await firstFinished.promise
          }
        }
        return rows
      }
      setSqlFixture({ queryRows: query })
      return runQueue(queue, eventKey)
    })
  }

  // Both workers read a due candidate before the first reschedules its failure.
  const first = runWorker("first").finally(() => firstFinished.resolve())
  await firstSelected.promise
  const second = runWorker("second")
  return Promise.all([first, second])
}

async function seedQueue(queue: Queue, status = "pending", nextAttempt = new Date(Date.now() - 1_000)): Promise<string> {
  const eventKey = `claim-race:${randomUUID()}`
  if (queue === "notification_deliveries") {
    await pool!.query(
      `INSERT INTO public.notification_deliveries
       (workspace_id,event_key,scope,destination_key,chat_id,text,attempt_count,status,next_attempt_at,last_attempt_at,destination_origin)
       VALUES ($1,$2,'group','group:fixture',$5,'Fixture notification',3,$3,$4,now()-interval '10 minutes','explicit')`,
      [workspaceId, eventKey, status, nextAttempt, chatId],
    )
  } else {
    await pool!.query(
      `INSERT INTO public.notification_outbox
       (workspace_id,event_key,event_type,entity_type,entity_id,payload,attempt_count,status,next_attempt_at,last_attempt_at)
       VALUES ($1,$2,'stream.created','stream',$3,'{}'::jsonb,3,$4,$5,now()-interval '10 minutes')`,
      [workspaceId, eventKey, randomUUID(), status, nextAttempt],
    )
  }
  return eventKey
}

async function readQueue(queue: Queue, eventKey: string): Promise<QueueState> {
  const result = await pool!.query<QueueState>(
    `SELECT status, attempt_count, next_attempt_at FROM public.${queue} WHERE event_key=$1`, [eventKey],
  )
  return result.rows[0]
}

suite("notification claims honor retry eligibility atomically in PostgreSQL", () => {
  beforeAll(async () => {
    await pool!.query("INSERT INTO public.workspaces (id,name,slug) VALUES ($1,'Queue claims',$2)", [workspaceId, `queue-claims-${workspaceId}`])
    await pool!.query("INSERT INTO public.telegram_groups(chat_id,title,type,active,workspace_id) VALUES($1,'Queue fixture','supergroup',true,$2)", [chatId, workspaceId])
    vi.stubEnv("TELEGRAM_BOT_TOKEN", "queue-fixture-token")
    vi.stubEnv("CONSOLE_BASE_URL", "https://console.example.test")
  })

  afterAll(async () => {
    if (pool) {
      await pool.query("DELETE FROM public.workspaces WHERE id=$1", [workspaceId])
      await pool.end()
    }
    vi.unstubAllEnvs()
    vi.unstubAllGlobals()
  })

  test("a stale delivery candidate cannot bypass Telegram retry-after or exhaust attempts", async () => {
    const send = vi.fn(async () => Response.json(
      { ok: false, error_code: 429, description: "Try later", parameters: { retry_after: 600 } }, { status: 429 },
    ))
    vi.stubGlobal("fetch", send)
    const eventKey = await seedQueue("notification_deliveries")
    const [first, second] = await competingRuns("notification_deliveries", eventKey)
    expect(first).toMatchObject({ attempted: 1, failed: 1, pendingRetry: 1 })
    expect(second).toMatchObject({ attempted: 0, failed: 0, pendingRetry: 0 })
    expect(send).toHaveBeenCalledOnce()
    const state = await readQueue("notification_deliveries", eventKey)
    expect(state).toMatchObject({ status: "pending", attempt_count: 4 })
    expect(state.next_attempt_at.getTime()).toBeGreaterThan(Date.now() + 590_000)

    await pool!.query("UPDATE public.notification_deliveries SET next_attempt_at=now()-interval '1 second' WHERE event_key=$1", [eventKey])
    send.mockImplementationOnce(async () => Response.json({ ok: true, result: { message_id: 7 } }))
    expect(await scopedRun("notification_deliveries", eventKey)).toMatchObject({ attempted: 1, sent: 1, failed: 0 })
    expect(await readQueue("notification_deliveries", eventKey)).toMatchObject({ status: "sent", attempt_count: 5 })
    expect(send).toHaveBeenCalledTimes(2)
  })

  test("a stale outbox candidate preserves backoff and can dispatch when eligible again", async () => {
    const eventKey = await seedQueue("notification_outbox")
    const [first, second] = await competingRuns("notification_outbox", eventKey)
    expect(first).toMatchObject({ attempted: 1, failed: 1, pendingRetry: 1 })
    expect(second).toMatchObject({ attempted: 0, failed: 0, pendingRetry: 0 })
    const state = await readQueue("notification_outbox", eventKey)
    expect(state).toMatchObject({ status: "pending", attempt_count: 4 })
    expect(state.next_attempt_at.getTime()).toBeGreaterThan(Date.now())

    await pool!.query(`UPDATE public.notification_outbox SET next_attempt_at=now()-interval '1 second',
      payload='{"title":"Recovered stream"}'::jsonb WHERE event_key=$1`, [eventKey])
    expect(await scopedRun("notification_outbox", eventKey)).toMatchObject({ attempted: 1, dispatched: 1, failed: 0 })
    expect(await readQueue("notification_outbox", eventKey)).toMatchObject({ status: "dispatched", attempt_count: 4 })
  })

  test.each(["notification_deliveries", "notification_outbox"] as const)("recovering an expired %s lease preserves its future retry", async (queue) => {
    const nextAttempt = new Date(Date.now() + 600_000)
    const eventKey = await seedQueue(queue, "processing", nextAttempt)
    expect(await scopedRun(queue, eventKey)).toMatchObject({ attempted: 0, failed: 0 })
    expect(await readQueue(queue, eventKey)).toEqual({ status: "pending", attempt_count: 3, next_attempt_at: nextAttempt })
  })
})
