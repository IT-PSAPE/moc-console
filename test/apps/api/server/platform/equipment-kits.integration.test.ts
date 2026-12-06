import { randomUUID } from "node:crypto"
import { Pool } from "pg"
import { afterAll, beforeAll, describe, expect, test } from "vitest"
import { withActor } from "@moc/backend/database"
import { createPlatformHandler } from "../../../../../apps/api/server/platform/handler"
import { platformRegistry } from "../../../../../apps/api/server/platform/registry"
import { requireWorkspacePermission } from "../../../../../apps/api/server/workspace-access"
import { createMocClient } from "../../../../../packages/sdk/src/client"

const databaseUrl = process.env.MOC_TEST_DATABASE_URL
const suite = databaseUrl ? describe : describe.skip
const pool = databaseUrl ? new Pool({ connectionString: databaseUrl }) : null
const editor = randomUUID()
const viewer = randomUUID()
const editorRole = randomUUID()
const viewerRole = randomUUID()
const workspace = randomUUID()
const otherWorkspace = randomUUID()

function clientFor(userId: string) {
  const handler = createPlatformHandler(platformRegistry, {
    authenticate: async () => ({ userId, email: null }),
    authorize: requireWorkspacePermission,
    isAllowedOrigin: () => true,
    withActor,
  })
  return createMocClient("http://equipment-kits.test", {
    async fetchImpl(input, init) {
      const request = new Request(input, init)
      let status = 200
      let body: unknown
      const response = {
        status(code: number) { status = code; return response },
        json(value: unknown) { body = value },
        setHeader() {},
      }
      await handler({
        method: request.method,
        headers: Object.fromEntries(request.headers.entries()),
        query: { capability: new URL(request.url).pathname.split("/").at(-1) },
        body: JSON.parse(await request.text()),
      }, response)
      return new Response(JSON.stringify(body), { status })
    },
  })
}

suite("workspace equipment kits through the SDK, platform, and PostgreSQL", () => {
  beforeAll(async () => {
    process.env.DATABASE_URL = databaseUrl
    for (const id of [editor, viewer]) {
      await pool!.query('INSERT INTO moc_auth."user" (id,name,email) VALUES ($1,$2,$3)', [id, "Kit tester", `${id}@example.test`])
      await pool!.query("INSERT INTO public.users (id,name,surname,email) VALUES ($1,$2,$3,$4)", [id, "Kit", "Tester", `${id}@example.test`])
    }
    for (const id of [workspace, otherWorkspace]) {
      await pool!.query("INSERT INTO public.workspaces (id,name,slug) VALUES ($1,$2,$2)", [id, `kit-${id}`])
    }
    await pool!.query(`
      INSERT INTO public.roles (id,name,can_create,can_read,can_update,can_delete)
      VALUES ($1,$3,true,true,true,true),($2,$4,false,true,false,false)
    `, [editorRole, viewerRole, `kit-editor-${editorRole}`, `kit-viewer-${viewerRole}`])
    await pool!.query(`
      INSERT INTO public.workspace_users (workspace_id,user_id,role_id)
      VALUES ($1,$3,$5),($2,$3,$5),($1,$4,$6)
    `, [workspace, otherWorkspace, editor, viewer, editorRole, viewerRole])
  })

  afterAll(async () => {
    await pool?.query("DELETE FROM public.workspaces WHERE id=ANY($1::uuid[])", [[workspace, otherWorkspace]])
    await pool?.query('DELETE FROM moc_auth."user" WHERE id=ANY($1::uuid[])', [[editor, viewer]])
    await pool?.query("DELETE FROM public.roles WHERE id=ANY($1::uuid[])", [[editorRole, viewerRole]])
    await pool?.end()
  })

  test("limits kit writes, isolates workspaces and fulfills the submitted quantities after the kit is deleted", async () => {
    const staff = clientFor(editor)
    const guest = clientFor(viewer)
    const draft = { id: randomUUID(), name: "Sunday livestream", quantities: { Camera: 2, Mixer: 1 } }

    await expect(guest.equipmentKits.create(draft, workspace)).rejects.toMatchObject({ status: 403 })
    await expect(staff.equipmentKits.create({ ...draft, quantities: { Camera: 1.5 } }, workspace)).rejects.toMatchObject({ status: 400 })
    await expect(staff.equipmentKits.create({ ...draft, quantities: { Unlisted: 1 } }, workspace)).rejects.toMatchObject({ status: 400 })
    await expect(staff.equipmentKits.create({ ...draft, quantities: {} }, workspace)).rejects.toMatchObject({ status: 400 })
    const [kit, retry] = await Promise.all([
      staff.equipmentKits.create(draft, workspace),
      staff.equipmentKits.create(draft, workspace),
    ])
    expect(retry).toEqual(kit)
    await expect(staff.equipmentKits.create({ ...draft, id: randomUUID(), name: draft.name.toUpperCase() }, workspace)).rejects.toMatchObject({ status: 409, code: "duplicate_equipment_kit" })
    await expect(guest.equipmentKits.update(kit, workspace)).rejects.toMatchObject({ status: 403 })
    await expect(guest.equipmentKits.delete(kit.id, kit.updatedAt, workspace)).rejects.toMatchObject({ status: 403 })
    await expect(staff.equipmentKits.list(otherWorkspace)).resolves.toEqual([])
    await expect(staff.equipmentKits.update(kit, otherWorkspace)).rejects.toMatchObject({ status: 404 })
    await expect(staff.equipmentKits.delete(kit.id, kit.updatedAt, otherWorkspace)).rejects.toMatchObject({ status: 404 })
    await expect(guest.publicSubmissions.listEquipmentKits(workspace)).resolves.toEqual([draft])
    await expect(guest.publicSubmissions.listEquipmentKits(otherWorkspace)).resolves.toEqual([])
    await expect(withActor({ role: "moc_public", workspaceId: workspace, userId: null }, db => db.query("SELECT * FROM public.equipment_kits"))).rejects.toMatchObject({ code: "42501" })

    const quantities = { ...draft.quantities, Camera: 3 }
    const submitted = await guest.publicSubmissions.submitBooking(workspace, {
      title: "Livestream request", bookedBy: "Kit borrower",
      checkedOutAt: new Date(Date.now() + 86_400_000).toISOString(),
      expectedReturnAt: new Date(Date.now() + 172_800_000).toISOString(),
      requestedEquipment: Object.keys(quantities), requestedEquipmentQuantities: quantities, otherEquipment: null,
    }, randomUUID())
    const edited = await staff.equipmentKits.update({ ...kit, name: "Studio livestream" }, workspace)
    await expect(staff.equipmentKits.update({ ...kit, name: edited.name }, workspace)).resolves.toEqual(edited)
    await expect(staff.equipmentKits.update({ ...kit, name: "Stale livestream" }, workspace)).rejects.toMatchObject({ status: 409, code: "stale_equipment_kit" })
    await expect(staff.equipmentKits.delete(kit.id, kit.updatedAt, workspace)).rejects.toMatchObject({ status: 409, code: "stale_delete" })
    await staff.equipmentKits.delete(edited.id, edited.updatedAt, workspace)
    await expect(staff.equipmentKits.create(draft, workspace)).rejects.toMatchObject({ status: 409, code: "creation_removed" })
    await expect(guest.publicSubmissions.listEquipmentKits(workspace)).resolves.toEqual([])
    await expect(staff.bookings.getById(submitted.bookingId, workspace)).resolves.toMatchObject({
      status: "booked",
      requestedEquipmentQuantities: quantities,
      items: [],
    })

    const inventory = await Promise.all(Object.entries(quantities).flatMap(([name, count]) =>
      Array.from({ length: count }, () => {
        const id = randomUUID()
        return staff.equipment.create({
          id, name, serialNumber: id, category: name === "Camera" ? "camera" : "audio",
          status: "available", location: "Store", lastActiveDate: new Date().toISOString(), thumbnail: null,
        }, workspace)
      }),
    ))
    const allocated = await staff.bookings.setEquipment(submitted.bookingId, inventory.map(item => item.id), [], workspace)
    expect(allocated.items).toHaveLength(4)
    const checkedOut = await staff.bookings.updateStatus(allocated.id, "checked_out", allocated.updatedAt, workspace)
    expect(checkedOut).toMatchObject({ status: "checked_out", requestedEquipmentQuantities: quantities })
    const returned = await staff.bookings.updateStatus(allocated.id, "returned", checkedOut.updatedAt, workspace)
    expect(returned).toMatchObject({ status: "returned", requestedEquipmentQuantities: quantities })
    const available = await staff.equipment.list(workspace)
    expect(available.every(item => item.status === "available")).toBe(true)
  }, 20_000)
})
