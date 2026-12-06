import { randomUUID } from "node:crypto"
import { Pool } from "pg"
import { afterAll, describe, expect, test } from "vitest"
import { withActor } from "@moc/backend/database"
import { operations } from "../../../../../apps/api/server/platform/requests"
import { beginActor, closeActor, createMembershipFixture, waitForBlocked } from "./membership-integrity-fixture"

const databaseUrl = process.env.MOC_TEST_DATABASE_URL
const suite = databaseUrl ? describe : describe.skip
const pool = databaseUrl ? new Pool({ connectionString: databaseUrl }) : null
if (databaseUrl) process.env.DATABASE_URL = databaseUrl

type Fixture = { workspaceId: string; users: string[]; requestId: string }

async function fixture(): Promise<Fixture> {
  const members = await createMembershipFixture(pool!)
  const requestId = randomUUID()
  await pool!.query("INSERT INTO public.requests (id,workspace_id,title,category,due_date,requested_by,who,what,when_text,where_text,why,how) VALUES ($1,$2,'Assignment test','event',now(),'Member','','','','','','')", [requestId, members.workspaceId])
  return { ...members, requestId }
}

async function add(data: Fixture, duty: string, actorId = data.users[0], userId = data.users[2], workspaceId = data.workspaceId): Promise<unknown> {
  return withActor({ userId: actorId, workspaceId, role: "moc_app" }, async db =>
    operations.addAssignee.run({ db, userId: actorId, workspaceId }, { requestId: data.requestId, userId, duty }))
}

async function duties(data: Fixture): Promise<string[]> {
  const result = await pool!.query<{ duty: string }>("SELECT duty FROM public.request_assignees WHERE request_id=$1 AND user_id=$2 ORDER BY duty", [data.requestId, data.users[2]])
  return result.rows.map(row => row.duty)
}

suite("request assignee integrity in disposable PostgreSQL", () => {
  afterAll(async () => { await pool?.end() })

  test("two concurrent first assignments serialize and retain only the later duty", async () => {
    const data = await fixture()
    const first = await beginActor(pool!, data.users[0], data.workspaceId)
    const second = await beginActor(pool!, data.users[1], data.workspaceId)
    try {
      const input = { requestId: data.requestId, userId: data.users[2], duty: "camera" }
      expect(await operations.addAssignee.run({ db: first.client, userId: data.users[0], workspaceId: data.workspaceId }, input)).toBe(true)
      const pending = Promise.allSettled([operations.addAssignee.run({ db: second.client, userId: data.users[1], workspaceId: data.workspaceId }, { ...input, duty: "audio" })])
      await waitForBlocked(pool!, second, first)
      await first.client.query("COMMIT")
      expect(await pending).toEqual([{ status: "fulfilled", value: true }])
      await second.client.query("COMMIT")
      expect(await duties(data)).toEqual(["audio"])
      expect(await add(data, "audio")).toBe(false)
    } finally {
      await closeActor(first)
      await closeActor(second)
    }
  })

  test.each(["add-first", "remove-first"])("add and remove share the same parent lock: %s", async order => {
    const data = await fixture()
    await add(data, "old")
    const first = await beginActor(pool!, data.users[0], data.workspaceId)
    const second = await beginActor(pool!, data.users[1], data.workspaceId)
    const input = { requestId: data.requestId, userId: data.users[2], duty: "new" }
    const context = { userId: data.users[0], workspaceId: data.workspaceId }
    const leading = order === "add-first" ? operations.addAssignee : operations.removeAssignee
    const following = order === "add-first" ? operations.removeAssignee : operations.addAssignee
    try {
      await leading.run({ ...context, db: first.client }, order === "add-first" ? input : { requestId: input.requestId, userId: input.userId })
      const pending = Promise.allSettled([following.run({ ...context, db: second.client }, order === "remove-first" ? input : { requestId: input.requestId, userId: input.userId })])
      await waitForBlocked(pool!, second, first)
      await first.client.query("COMMIT")
      expect((await pending)[0].status).toBe("fulfilled")
      await second.client.query("COMMIT")
      expect(await duties(data)).toEqual(order === "add-first" ? [] : ["new"])
    } finally {
      await closeActor(first)
      await closeActor(second)
    }
  })

  test.each(["camera", "lighting"])("legacy duplicates collapse to the requested %s duty", async duty => {
    const data = await fixture()
    await pool!.query("INSERT INTO public.request_assignees (request_id,user_id,duty) VALUES ($1,$2,'camera'),($1,$2,'audio')", [data.requestId, data.users[2]])
    expect(await add(data, duty)).toBe(true)
    expect(await duties(data)).toEqual([duty])
    expect(await add(data, duty)).toBe(false)
  })

  test("custom create-only and update-only roles retain distinct authority", async () => {
    const data = await fixture()
    const createRole = randomUUID(), updateRole = randomUUID()
    await pool!.query("INSERT INTO public.roles (id,name,can_read,can_create,can_update) VALUES ($1::uuid,$1::text,true,true,false),($2::uuid,$2::text,true,false,true)", [createRole, updateRole])
    await pool!.query("UPDATE public.workspace_users SET role_id=CASE WHEN user_id=$2 THEN $4::uuid ELSE $5::uuid END WHERE workspace_id=$1 AND user_id=ANY($3::uuid[])", [data.workspaceId, data.users[0], data.users.slice(0, 2), createRole, updateRole])
    expect(await add(data, "camera")).toBe(true)
    expect(await add(data, "camera")).toBe(false)
    await expect(add(data, "audio")).rejects.toMatchObject({ code: "42501" })
    await pool!.query("INSERT INTO public.request_assignees (request_id,user_id,duty) VALUES ($1,$2,'audio')", [data.requestId, data.users[2]])
    expect(await add(data, "lighting", data.users[1])).toBe(true)
    expect(await duties(data)).toEqual(["lighting"])
    await pool!.query("DELETE FROM public.request_assignees WHERE request_id=$1", [data.requestId])
    await expect(add(data, "camera", data.users[1])).rejects.toMatchObject({ code: "42501" })
  })

  test("RPC authorization and workspace/member checks cannot be bypassed", async () => {
    const data = await fixture()
    const foreign = await fixture()
    expect(await add(data, "camera", data.users[0], foreign.users[2])).toBe(false)
    expect(await add(data, "camera", foreign.users[0], foreign.users[2], foreign.workspaceId)).toBe(false)
    await expect(add(data, "camera", foreign.users[0])).rejects.toMatchObject({ code: "42501" })
    await pool!.query("UPDATE public.workspace_users SET role_id=(SELECT id FROM public.roles WHERE name='viewer') WHERE workspace_id=$1 AND user_id=$2", [data.workspaceId, data.users[0]])
    await expect(add(data, "camera")).rejects.toMatchObject({ code: "42501" })
    await expect(withActor({ userId: data.users[0], workspaceId: data.workspaceId, role: "moc_app" }, db =>
      operations.removeAssignee.run({ db, userId: data.users[0], workspaceId: data.workspaceId }, { requestId: data.requestId, userId: data.users[2] }))).rejects.toMatchObject({ code: "42501" })
    expect(await duties(data)).toEqual([])
  })

  test("a waiting assignment mutation rechecks an actor's revoked write permission", async () => {
    const data = await fixture()
    const first = await beginActor(pool!, data.users[0], data.workspaceId)
    const second = await beginActor(pool!, data.users[1], data.workspaceId)
    try {
      await first.client.query("SELECT id FROM public.requests WHERE id=$1 FOR UPDATE", [data.requestId])
      const pending = Promise.allSettled([operations.addAssignee.run({ db: second.client, userId: data.users[1], workspaceId: data.workspaceId }, { requestId: data.requestId, userId: data.users[2], duty: "camera" })])
      await waitForBlocked(pool!, second, first)
      await pool!.query("UPDATE public.workspace_users SET role_id=(SELECT id FROM public.roles WHERE name='viewer') WHERE workspace_id=$1 AND user_id=$2", [data.workspaceId, data.users[1]])
      await first.client.query("COMMIT")
      expect(await pending).toMatchObject([{ status: "rejected", reason: { code: "42501" } }])
      await second.client.query("ROLLBACK")
      expect(await duties(data)).toEqual([])
    } finally {
      await closeActor(first)
      await closeActor(second)
    }
  })
})
