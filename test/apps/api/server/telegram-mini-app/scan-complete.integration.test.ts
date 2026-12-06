import { randomUUID } from "node:crypto"
import { Pool } from "pg"
import { afterAll, afterEach, beforeAll, describe, expect, test, vi } from "vitest"
import type { MiniAppRequest } from "@moc/notifications"
import type { ApiResponse } from "../../../../../apps/api/server/http"
import { processOutboxEvent } from "../../../../../apps/api/server/notifications/outbox"
import { handleTelegramMiniApp } from "../../../../../apps/api/server/telegram-mini-app/handler"
import { FIXTURE_BOT_TOKEN, signInitData } from "./signed-init-data.fixture"

const target = process.env.MOC_TEST_DATABASE_URL
const local = target && ["localhost", "127.0.0.1", "[::1]"].includes(new URL(target).hostname)
const suite = local ? describe : describe.skip
const pool = local ? new Pool({ connectionString: target }) : null
const workspaceId = randomUUID()
const roleId = randomUUID()
const userIds = [randomUUID(), randomUUID()]
const telegramIds = userIds.map(id => `fixture-${id}`)
const groupChat = `fixture-group-${workspaceId}`
const origin = "https://request.example.test"

type Scan = Omit<Extract<MiniAppRequest, { op: "booking.scan_complete" }>, "op" | "initData">

async function submit(scan: Scan, telegramUserId = telegramIds[0]): Promise<{ status: number; body: unknown }> {
  const initData = signInitData({ auth_date: String(Math.floor(Date.now() / 1_000)), user: JSON.stringify({ id: telegramUserId }) })
  const body = { ...scan, op: "booking.scan_complete", initData }
  const observed = { status: 0, body: undefined as unknown }
  const response: ApiResponse = {
    status(code) { observed.status = code; return response },
    json(value) { observed.body = value },
    setHeader() {},
  }
  await handleTelegramMiniApp({ method: "POST", body, headers: { origin, "content-length": String(JSON.stringify(body).length) } }, response)
  return observed
}

async function createScan(): Promise<Scan> {
  const bookingId = randomUUID(), equipmentId = randomUUID(), itemId = randomUUID()
  await pool!.query(`INSERT INTO public.bookings (id,workspace_id,title,tracking_code,booked_by,checked_out_at,expected_return_at)
    VALUES ($1,$2,'Fixture scan',$3,'Fixture requester',now()+interval '1 hour',now()+interval '2 hours')`,
  [bookingId, workspaceId, `EQ-${bookingId}`])
  await pool!.query(`INSERT INTO public.equipment (id,workspace_id,name,serial_number,category,location)
    VALUES ($1,$2,'Camera',$1::uuid::text,'camera','Inventory')`, [equipmentId, workspaceId])
  await pool!.query("INSERT INTO public.booking_items (id,booking_id,equipment_id) VALUES ($1,$2,$3)", [itemId, bookingId, equipmentId])
  await pool!.query(`INSERT INTO public.notification_deliveries
    (workspace_id,event_key,event_type,scope,destination_key,chat_id,text,entity_type,entity_id,destination_origin,status,telegram_message_id)
    VALUES ($1,$2,'booking.created','group',$2,$3,'Fixture booking','booking',$4,'explicit','sent',72)`,
  [workspaceId, `fixture-original:${bookingId}`, groupChat, bookingId])
  return { bookingId, mode: "check_out", scannedItemIds: [itemId], idempotencyKey: randomUUID() }
}

function stubTelegram({ failEdit = false } = {}): string[] {
  const replies: string[] = []
  vi.stubGlobal("fetch", async (url: string, request: RequestInit) => {
    const method = url.split("/").at(-1)
    if (method === "sendRichMessage") {
      const body = JSON.parse(String(request.body)) as { rich_message: { html: string }; reply_parameters: unknown }
      expect(body.reply_parameters).toEqual({ message_id: 72, allow_sending_without_reply: true })
      replies.push(body.rich_message.html)
    }
    if (failEdit && method === "editMessageText") {
      return Response.json({ ok: false, error_code: 429, description: "Fixture throttled", parameters: { retry_after: 30 } })
    }
    return Response.json({ ok: true, result: { message_id: 80 + replies.length } })
  })
  return replies
}

async function scanOutbox(bookingId: string) {
  return (await pool!.query(`SELECT status,attempt_count,payload FROM public.notification_outbox
    WHERE entity_id=$1 AND event_type='booking.scan_completed' ORDER BY created_at`, [bookingId])).rows
}

suite("Telegram Mini App equipment scan retries with PostgreSQL", () => {
  beforeAll(async () => {
    vi.stubEnv("DATABASE_URL", target)
    vi.stubEnv("ALLOWED_ORIGINS", origin)
    vi.stubEnv("CONSOLE_BASE_URL", "https://console.example.test")
    vi.stubEnv("TELEGRAM_BOT_TOKEN", FIXTURE_BOT_TOKEN)
    vi.stubEnv("TELEGRAM_BOT_USERNAME", "fixture_bot")
    await pool!.query("INSERT INTO public.workspaces (id,name,slug) VALUES ($1,'Scan fixture',$1::uuid::text)", [workspaceId])
    await pool!.query("INSERT INTO public.telegram_groups (chat_id,title,type,active,workspace_id) VALUES ($1,'Fixture','supergroup',true,$2)", [groupChat, workspaceId])
    await pool!.query("INSERT INTO public.roles (id,name,can_read,can_update) VALUES ($1,$1::uuid::text,true,true)", [roleId])
    for (const [index, userId] of userIds.entries()) {
      const email = `${userId}@example.test`
      await pool!.query('INSERT INTO moc_auth."user" (id,name,email) VALUES ($1,\'Scan fixture\',$2)', [userId, email])
      await pool!.query("INSERT INTO public.users (id,name,surname,email,telegram_chat_id) VALUES ($1,'Fixture',$2,$3,$4)", [userId, `Member ${index + 1}`, email, telegramIds[index]])
      await pool!.query("INSERT INTO public.workspace_users (workspace_id,user_id,role_id) VALUES ($1,$2,$3)", [workspaceId, userId, roleId])
    }
  })

  afterEach(() => vi.unstubAllGlobals())

  afterAll(async () => {
    await pool!.query("DELETE FROM public.workspaces WHERE id=$1", [workspaceId])
    await pool!.query('DELETE FROM moc_auth."user" WHERE id=ANY($1::uuid[])', [userIds])
    await pool!.query("DELETE FROM public.roles WHERE id=$1", [roleId])
    vi.unstubAllEnvs()
    await pool!.end()
  })

  test("returns current detail on authorized replay and sends one reply per actor and scan intent", async () => {
    const scan = await createScan()
    const replies = stubTelegram()
    const checkout = { status: 200, body: { ok: true, detail: { status: { value: "checked_out" } } } }
    const [first, duplicate] = await Promise.all([submit(scan), submit(scan)])
    expect(first).toMatchObject(checkout)
    expect(duplicate).toMatchObject(checkout)
    expect(await submit({ ...scan, scannedItemIds: [] })).toMatchObject(checkout)
    expect(replies).toEqual([expect.stringContaining("Check-out scan by Fixture Member 1 — 1/1 items scanned")])
    expect(await scanOutbox(scan.bookingId)).toMatchObject([{ status: "dispatched", payload: { telegramActor: { source: "member", name: "Fixture Member 1" } } }])

    expect(await submit({ ...scan, idempotencyKey: randomUUID() })).toMatchObject(checkout)
    expect(await submit(scan, telegramIds[1])).toMatchObject(checkout)
    expect(replies).toHaveLength(3)
    expect(replies[2]).toContain("Check-out scan by Fixture Member 2")

    const returned = { status: 200, body: { ok: true, detail: { status: { value: "returned" } } } }
    expect(await submit({ ...scan, mode: "return", idempotencyKey: randomUUID() })).toMatchObject(returned)
    expect(await submit(scan)).toMatchObject(returned)
    expect(replies).toHaveLength(4)

    await pool!.query("DELETE FROM public.workspace_users WHERE workspace_id=$1 AND user_id=$2", [workspaceId, userIds[1]])
    expect(await submit(scan, telegramIds[1])).toMatchObject({ status: 403, body: { error: "forbidden" } })
    expect(replies).toHaveLength(4)
    const { rows } = await pool!.query<{ changes: Array<{ field: string; before: unknown; after: unknown }> }>(`SELECT changes FROM public.item_activity
      WHERE item_id=$1 AND item_kind='booking' AND event_type='updated' ORDER BY created_at`, [scan.bookingId])
    expect(rows.flatMap(row => row.changes).filter(change => change.field === "status")).toEqual([
      { field: "status", before: "booked", after: "checked_out" },
      { field: "status", before: "checked_out", after: "returned" },
    ])
  })

  test("an unkeyed replay and a failed Telegram edit share one durable scan record", async () => {
    const scan = { ...await createScan(), idempotencyKey: undefined }
    const replies = stubTelegram({ failEdit: true })
    expect(await submit(scan)).toMatchObject({ status: 200, body: { ok: true } })
    expect(await submit({ ...scan, scannedItemIds: [...scan.scannedItemIds, scan.scannedItemIds[0].toUpperCase()] })).toMatchObject({ status: 200, body: { ok: true } })
    expect(replies).toHaveLength(0)
    expect(await scanOutbox(scan.bookingId)).toMatchObject([{ status: "pending", attempt_count: 1 }])

    const { rows: [event] } = await pool!.query<{ event_key: string }>(`UPDATE public.notification_outbox SET next_attempt_at=now()
      WHERE entity_id=$1 AND event_type='booking.scan_completed' RETURNING event_key`, [scan.bookingId])
    const recoveredReplies = stubTelegram()
    expect(await processOutboxEvent(event.event_key)).toMatchObject({ dispatched: 1, failed: 0 })
    expect(recoveredReplies).toEqual([expect.stringContaining("Check-out scan")])
    expect(await submit(scan)).toMatchObject({ status: 200, body: { ok: true } })
    expect(recoveredReplies).toHaveLength(1)
    expect(await scanOutbox(scan.bookingId)).toMatchObject([{ status: "dispatched", attempt_count: 1 }])
  })

  test("a checkout scan cannot waive requested equipment that was never allocated", async () => {
    const scan = await createScan()
    const replies = stubTelegram()
    await pool!.query("UPDATE public.bookings SET requested_equipment=ARRAY['Camera'], requested_equipment_quantities='{\"Camera\":2}' WHERE id=$1", [scan.bookingId])
    expect(await submit(scan)).toMatchObject({ status: 409, body: { error: "invalid_transition", message: expect.stringContaining("confirm the partial checkout in MOC Console") } })
    const { rows } = await pool!.query("SELECT status, actual_checked_out_at FROM public.bookings WHERE id=$1", [scan.bookingId])
    expect(rows).toEqual([{ status: "booked", actual_checked_out_at: null }])
    expect(await scanOutbox(scan.bookingId)).toEqual([])
    expect(replies).toHaveLength(0)
  })

  test("a failed scan outbox insert rolls back checkout and permits a retry", async () => {
    const scan = await createScan()
    const replies = stubTelegram()
    await pool!.query(`CREATE FUNCTION public.reject_fixture_scan_outbox() RETURNS trigger LANGUAGE plpgsql AS $$
      BEGIN
        IF NEW.entity_id='${scan.bookingId}' AND NEW.event_type='booking.scan_completed' THEN
          RAISE EXCEPTION 'Fixture outbox write failed';
        END IF;
        RETURN NEW;
      END $$;
      CREATE TRIGGER reject_fixture_scan_outbox BEFORE INSERT ON public.notification_outbox
      FOR EACH ROW EXECUTE FUNCTION public.reject_fixture_scan_outbox()`)
    try {
      expect(await submit(scan)).toMatchObject({ status: 400, body: { error: "invalid" } })
      const { rows } = await pool!.query("SELECT status FROM public.bookings WHERE id=$1", [scan.bookingId])
      expect(rows).toEqual([{ status: "booked" }])
      expect(await scanOutbox(scan.bookingId)).toEqual([])
      expect(replies).toHaveLength(0)
    } finally {
      await pool!.query("DROP TRIGGER reject_fixture_scan_outbox ON public.notification_outbox; DROP FUNCTION public.reject_fixture_scan_outbox()")
    }
    expect(await submit(scan)).toMatchObject({ status: 200, body: { ok: true, detail: { status: { value: "checked_out" } } } })
    expect(replies).toHaveLength(1)
  })
})
