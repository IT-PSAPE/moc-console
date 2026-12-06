import { afterAll, beforeAll, describe, expect, test } from "vitest"
import { randomUUID } from "node:crypto"
import { Pool } from "pg"
import { withActor } from "@moc/backend/database"
import { createEquipmentClient } from "../../../../../packages/sdk/src/equipment"
import { createMocTransport } from "../../../../../packages/sdk/src/transport"
import type { Equipment } from "@moc/types/equipment"
import { createPlatformHandler } from "../../../../../apps/api/server/platform/handler"
import { operations } from "../../../../../apps/api/server/platform/equipment"
import { requireWorkspacePermission } from "../../../../../apps/api/server/workspace-access"

const databaseUrl = process.env.MOC_TEST_DATABASE_URL
const suite = databaseUrl ? describe : describe.skip
const pool = databaseUrl ? new Pool({ connectionString: databaseUrl }) : null
const userId = randomUUID()
const roleId = randomUUID()
const workspaceId = randomUUID()
const foreignWorkspaceId = randomUUID()
const equipmentId = randomUUID()
const handler = createPlatformHandler({ equipment: operations }, {
  authenticate: async () => ({ userId, email: null }),
  authorize: requireWorkspacePermission,
  isAllowedOrigin: () => true,
  withActor,
})

async function fetchApi(input: Parameters<typeof fetch>[0], init?: Parameters<typeof fetch>[1]): Promise<Response> {
  const request = new Request(input, init)
  let status = 200
  let body: unknown
  const headers = new Headers()
  const response = {
    status(code: number) { status = code; return response },
    json(value: unknown) { body = value },
    setHeader(name: string, value: string | string[]) { headers.set(name, Array.isArray(value) ? value.join(", ") : value) },
  }
  await handler({
    method: request.method,
    headers: Object.fromEntries(request.headers.entries()),
    query: { capability: "equipment" },
    body: JSON.parse(await request.text()),
  }, response)
  return new Response(JSON.stringify(body), { status, headers })
}

const client = createEquipmentClient(createMocTransport("http://equipment.test", { fetchImpl: fetchApi }))

suite("equipment SDK through the real API and PostgreSQL authorization", () => {
  beforeAll(async () => {
    if (!pool) return
    process.env.DATABASE_URL = databaseUrl
    await pool.query('INSERT INTO moc_auth."user" (id,name,email) VALUES ($1,\'Equipment Editor\',$2)', [userId, `${userId}@example.test`])
    await pool.query("INSERT INTO public.users (id,name,surname,email) VALUES ($1,'Equipment','Editor',$2)", [userId, `${userId}@example.test`])
    for (const id of [workspaceId, foreignWorkspaceId]) {
      await pool.query("INSERT INTO public.workspaces (id,name,slug) VALUES ($1,$2,$2)", [id, `equipment-sdk-${id}`])
    }
    await pool.query("INSERT INTO public.roles (id,name,can_create,can_read,can_update,can_delete) VALUES ($1,$2,true,true,true,true)", [roleId, `equipment-sdk-${roleId}`])
    await pool.query("INSERT INTO public.workspace_users (workspace_id,user_id,role_id) VALUES ($1,$3,$4),($2,$3,$4)", [workspaceId, foreignWorkspaceId, userId, roleId])
  })

  afterAll(async () => {
    if (!pool) return
    await pool.query("DELETE FROM public.workspaces WHERE id=ANY($1::uuid[])", [[workspaceId, foreignWorkspaceId]])
    await pool.query('DELETE FROM moc_auth."user" WHERE id=$1', [userId])
    await pool.query("DELETE FROM public.roles WHERE id=$1", [roleId])
    await pool.end()
  })

  test("Console-shaped create and update exclude derived ownership and preserve exact versions", async () => {
    const draft: Equipment = {
      id: equipmentId, name: "SDK camera", serialNumber: equipmentId, category: "camera", status: "available", location: "Shelf",
      lastActiveDate: "2026-11-18", thumbnail: null, bookedBy: "Forged owner", updatedAt: "2020-01-01T00:00:00.000000Z",
    }
    const created = await client.create(draft, workspaceId)
    expect(created).toMatchObject({ name: draft.name, bookedBy: null })
    expect(created.updatedAt).toMatch(/\.\d{6}Z$/)
    const edits = await Promise.allSettled([
      client.update({ ...created, location: "First editor" }, workspaceId),
      client.update({ ...created, status: "maintenance" }, workspaceId),
    ])
    const successes = edits.filter(result => result.status === "fulfilled")
    const failures = edits.filter(result => result.status === "rejected")
    expect(successes).toHaveLength(1)
    expect(failures).toHaveLength(1)
    expect(failures[0].reason).toMatchObject({ status: 409, code: "stale_equipment" })
    const current = await client.getById(equipmentId, workspaceId)
    expect(current).toEqual(successes[0].value)
    expect(current?.updatedAt).not.toBe(created.updatedAt)
    await expect(client.update({ ...current!, name: "Wrong workspace" }, foreignWorkspaceId)).rejects.toMatchObject({ status: 404, code: "not_found" })
    const updated = await client.update({ ...current!, name: "Fresh version save" }, workspaceId)
    expect(updated.name).toBe("Fresh version save")
    expect(updated.updatedAt).not.toBe(current?.updatedAt)
  })

  test("booking status triggers advance inventory versions and archived bookings have no active borrower", async () => {
    const bookingId = randomUUID()
    const before = await client.updateStatus(equipmentId, "available", workspaceId)
    await pool!.query(`INSERT INTO public.bookings (id,workspace_id,title,booked_by,tracking_code,checked_out_at,expected_return_at,status)
      VALUES ($1,$2,'Camera reservation','Borrower',$3,now()+interval '1 day',now()+interval '2 days','booked')`, [bookingId, workspaceId, `BKG-${bookingId}`])
    await pool!.query("INSERT INTO public.booking_items (booking_id,equipment_id) VALUES ($1,$2)", [bookingId, equipmentId])
    const reserved = await client.getById(equipmentId, workspaceId)
    expect(reserved).toMatchObject({ status: "booked", bookedBy: "Borrower" })
    expect(reserved?.updatedAt).not.toBe(before.updatedAt)
    await expect(client.update({ ...before, location: "Stale inventory edit" }, workspaceId)).rejects.toMatchObject({ status: 409, code: "stale_equipment" })
    await pool!.query("UPDATE public.bookings SET status='archived' WHERE id=$1", [bookingId])
    const archived = await client.getById(equipmentId, workspaceId)
    expect(archived).toMatchObject({ status: "available", bookedBy: null })
    expect(archived?.updatedAt).not.toBe(reserved?.updatedAt)
  })
})
