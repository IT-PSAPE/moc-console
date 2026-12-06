import { randomUUID } from "node:crypto"
import { Pool } from "pg"
import { withActor } from "@moc/backend/database"
import { afterAll, afterEach, describe, expect, test, vi } from "vitest"
import assignmentNotification, { assignmentEventKey } from "../../../../apps/api/server/routes/notifications/assignment.js"
import { operations } from "../../../../apps/api/server/platform/requests.js"
import type { ApiResponse } from "../../../../apps/api/server/http.js"
import { authCookieHeaders, configureAuthSessionTestEnvironment, mockAuthSessionResponse } from "../auth-test-session.js"
import { createMembershipFixture } from "./platform/membership-integrity-fixture.js"

const databaseUrl = process.env.MOC_TEST_DATABASE_URL
const databaseTarget = databaseUrl ? new URL(databaseUrl) : null
const host = databaseTarget?.searchParams.get("host") ?? databaseTarget?.hostname ?? ""
const local = host.startsWith("/") || ["127.0.0.1", "localhost", "[::1]"].includes(host)
const suite = databaseUrl && local ? describe : describe.skip
const pool = databaseUrl && local ? new Pool({ connectionString: databaseUrl }) : null

type AssignmentInput = { requestId: string; userId: string; duty: string }

async function assign(actorId: string, workspaceId: string, input: AssignmentInput): Promise<unknown> {
  return withActor({ userId: actorId, workspaceId, role: "moc_app" }, db =>
    operations.addAssignee.run({ db, userId: actorId, workspaceId }, input))
}

async function wake(actorId: string, { requestId, userId, duty }: AssignmentInput, telegram: typeof fetch): Promise<{ status: number; body: unknown }> {
  mockAuthSessionResponse(actorId)
  vi.stubGlobal("fetch", telegram)
  const result = { status: 200, body: undefined as unknown }
  const response: ApiResponse = {
    status(code) { result.status = code; return response },
    setHeader() {},
    json(body) { result.body = body },
    end() {},
  }
  await assignmentNotification({ method: "POST", headers: authCookieHeaders, body: { kind: "request", parentId: requestId, userId, duty } }, response)
  return result
}

async function createRequest(workspaceId: string): Promise<string> {
  const requestId = randomUUID()
  await pool!.query(`INSERT INTO public.requests (id,workspace_id,title,category,due_date,requested_by,who,what,when_text,where_text,why,how)
    VALUES ($1,$2,'Assignment notification','event',now(),'Requester','','','','','','')`, [requestId, workspaceId])
  return requestId
}

suite("request assignment notifications in disposable PostgreSQL", () => {
  afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals() })
  afterAll(async () => { await pool?.end() })

  test("only the creator can wake their original assignment with create permission, and an updater can wake a legacy assignment", async () => {
    const { workspaceId, users: [creatorId, otherCreatorId, updaterId, userId] } = await createMembershipFixture(pool!, 4)
    const createRoleId = randomUUID(), updateRoleId = randomUUID()
    const chatId = BigInt(`0x${randomUUID().replaceAll("-", "").slice(0, 12)}`).toString()
    await pool!.query(`INSERT INTO public.roles (id,name,can_read,can_create,can_update)
      VALUES ($1::uuid,$1::text,true,true,false),($2::uuid,$2::text,true,false,true)`, [createRoleId, updateRoleId])
    await pool!.query("UPDATE public.workspace_users SET role_id=$1 WHERE workspace_id=$2 AND user_id=ANY($3::uuid[])", [createRoleId, workspaceId, [creatorId, otherCreatorId]])
    await pool!.query("UPDATE public.workspace_users SET role_id=$1 WHERE workspace_id=$2 AND user_id=$3", [updateRoleId, workspaceId, updaterId])
    await pool!.query("UPDATE public.users SET telegram_chat_id=$1 WHERE id=$2", [chatId, userId])

    const restoreAuth = configureAuthSessionTestEnvironment()
    vi.stubEnv("DATABASE_URL", databaseUrl)
    vi.stubEnv("TELEGRAM_BOT_TOKEN", "assignment-notification-fixture")
    vi.stubEnv("CONSOLE_BASE_URL", "https://console.example.test")
    const telegram = vi.fn<typeof fetch>(async (input, init) => {
      const url = new URL(String(input))
      expect(url.hostname).toBe("api.telegram.org")
      expect(url.pathname).toMatch(/\/send(?:Rich)?Message$/)
      expect(JSON.parse(String(init?.body))).toMatchObject({ chat_id: chatId })
      return Response.json({ ok: true, result: { message_id: 101 } })
    })

    try {
      const created = { requestId: await createRequest(workspaceId), userId, duty: "Camera" }
      expect(await assign(creatorId, workspaceId, created)).toBe(true)
      const denied = { status: 403, body: { error: "Insufficient workspace permission" } }
      expect(await wake(otherCreatorId, created, telegram)).toEqual(denied)
      expect(await wake(creatorId, { ...created, duty: "Different duty" }, telegram)).toEqual(denied)
      expect(telegram).not.toHaveBeenCalled()

      expect(await wake(creatorId, created, telegram)).toMatchObject({ status: 200, body: { ok: true, sent: 1 } })
      expect(await wake(creatorId, created, telegram)).toMatchObject({ status: 200, body: { ok: true, attempted: 0, sent: 0 } })
      expect(telegram).toHaveBeenCalledTimes(1)
      const { rows: [stored] } = await pool!.query<{ id: string }>("SELECT id FROM public.request_assignees WHERE request_id=$1 AND user_id=$2", [created.requestId, userId])
      const delivery = await pool!.query("SELECT status, recipient_user_id, telegram_message_id::int AS message_id FROM public.notification_deliveries WHERE event_key=$1", [assignmentEventKey("request", stored.id)])
      expect(delivery.rows).toEqual([{ status: "sent", recipient_user_id: userId, message_id: 101 }])

      await pool!.query("UPDATE public.roles SET can_read=false WHERE id=$1", [createRoleId])
      expect(await wake(creatorId, created, telegram)).toEqual(denied)
      await pool!.query("UPDATE public.roles SET can_read=true WHERE id=$1", [createRoleId])

      const revised = { ...created, requestId: await createRequest(workspaceId) }
      expect(await assign(creatorId, workspaceId, revised)).toBe(true)
      expect(await assign(updaterId, workspaceId, { ...revised, duty: "Audio" })).toBe(true)
      expect(await assign(updaterId, workspaceId, revised)).toBe(true)
      expect(await wake(creatorId, revised, telegram)).toEqual(denied)

      const legacy = { ...created, requestId: await createRequest(workspaceId) }
      await pool!.query("INSERT INTO public.request_assignees (request_id,user_id,duty) VALUES ($1,$2,$3)", [legacy.requestId, userId, legacy.duty])
      expect(await wake(creatorId, legacy, telegram)).toEqual(denied)
      expect(telegram).toHaveBeenCalledTimes(1)
      expect(await wake(updaterId, legacy, telegram)).toMatchObject({ status: 200, body: { ok: true, sent: 1 } })
      expect(telegram).toHaveBeenCalledTimes(2)
    } finally {
      restoreAuth()
    }
  }, 15_000)
})
