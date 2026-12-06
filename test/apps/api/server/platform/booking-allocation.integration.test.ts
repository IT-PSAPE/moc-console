import { randomUUID } from "node:crypto"
import { afterAll, beforeAll, beforeEach, describe, expect, test } from "vitest"
import { Pool } from "pg"
import { withActor } from "@moc/backend/database"
import type { Booking } from "@moc/types/equipment"
import { operations as bookings } from "../../../../../apps/api/server/platform/bookings"
import { operations as submissions } from "../../../../../apps/api/server/platform/public"
import { getPublicSubmissionStore, SubmissionInvalidError } from "../../../../../apps/api/server/public-submissions/store"
import { applyTelegramAction } from "../../../../../apps/api/server/telegram-actions"

const databaseUrl = process.env.MOC_TEST_DATABASE_URL
const suite = databaseUrl ? describe : describe.skip
const pool = databaseUrl ? new Pool({ connectionString: databaseUrl }) : null
const workspaceId = randomUUID()
const foreignWorkspaceId = randomUUID()
const editorId = randomUUID()
const viewerId = randomUUID()
const editorRoleId = randomUUID()
const viewerRoleId = randomUUID()
const camera = { id: randomUUID(), name: "Sony camera" }
const mixer = { id: randomUUID(), name: "Mixing desk" }
const { id: cameraId } = camera
const { id: mixerId } = mixer
const foreignId = randomUUID()
const maintenanceId = randomUUID()
const telegramUserId = String(Date.now())

type EquipmentIntent = { requestedEquipment: string[]; otherEquipment: string | null }

async function createBooking(intent: EquipmentIntent = { requestedEquipment: [" Camera ", "Mixer"], otherEquipment: "Two microphone stands" }): Promise<string> {
  const result = await withActor({ userId: null, workspaceId: null, role: "moc_public" }, async db => {
    return submissions.submitBooking.run({ db, userId: "", workspaceId: "" }, {
      workspaceId,
      data: {
        title: "Equipment for Sunday", bookedBy: "Media team",
        ...intent,
        checkedOutAt: new Date(Date.now() + 3_600_000).toISOString(),
        expectedReturnAt: new Date(Date.now() + 86_400_000).toISOString(),
      },
    }) as Promise<{ bookingId: string }>
  })
  return result.bookingId
}

async function readBooking(id: string): Promise<Booking> {
  return withActor({ userId: editorId, workspaceId, role: "moc_app" }, async db => {
    return bookings.getById.run({ db, userId: editorId, workspaceId }, { id }) as Promise<Booking>
  })
}

async function allocate(id: string, equipmentIds: string[], expectedEquipmentIds: string[], userId = editorId): Promise<Booking> {
  return withActor({ userId, workspaceId, role: "moc_app" }, async db => {
    return bookings.setEquipment.run({ db, userId, workspaceId }, { id, equipmentIds, expectedEquipmentIds }) as Promise<Booking>
  })
}

async function update(booking: Booking): Promise<Booking> {
  return withActor({ userId: editorId, workspaceId, role: "moc_app" }, async db =>
    bookings.update.run({ db, userId: editorId, workspaceId }, { booking }) as Promise<Booking>)
}

async function status(id: string, next: Booking["status"], expectedUpdatedAt?: string): Promise<Booking> {
  const version = expectedUpdatedAt ?? (await readBooking(id)).updatedAt
  return withActor({ userId: editorId, workspaceId, role: "moc_app" }, async db =>
    bookings.updateStatus.run({ db, userId: editorId, workspaceId }, { id, status: next, expectedUpdatedAt: version }) as Promise<Booking>)
}

async function seedAllocatedBooking(gear: typeof camera = camera): Promise<Booking> {
  const id = await createBooking({ requestedEquipment: [gear.name], otherEquipment: null })
  return allocate(id, [gear.id], [])
}

async function seedOverdueBooking(gear: typeof camera = camera): Promise<Booking> {
  const booking = await seedAllocatedBooking(gear)
  await pool!.query("UPDATE public.bookings SET checked_out_at=now()-interval '2 days', expected_return_at=now()-interval '1 day' WHERE id=$1", [booking.id])
  return readBooking(booking.id)
}

suite("Public booking intent and staff inventory allocation", () => {
  beforeAll(async () => {
    if (!pool) return
    process.env.DATABASE_URL = databaseUrl
    for (const id of [workspaceId, foreignWorkspaceId]) {
      await pool.query("INSERT INTO public.workspaces (id,name,slug) VALUES ($1,$2,$2)", [id, `allocation-${id}`])
    }
    for (const id of [editorId, viewerId]) {
      await pool.query('INSERT INTO moc_auth."user" (id,name,email) VALUES ($1,\'Allocation tester\',$2)', [id, `allocation-${id}@example.test`])
      await pool.query("INSERT INTO public.users (id,name,surname,email) VALUES ($1,'Allocation','Tester',$2)", [id, `allocation-${id}@example.test`])
    }
    await pool.query("UPDATE public.users SET telegram_chat_id=$2 WHERE id=$1", [editorId, telegramUserId])
    await pool.query("INSERT INTO public.roles (id,name,can_read,can_update) VALUES ($1,$2,true,true),($3,$4,true,false)",
      [editorRoleId, `allocation-editor-${editorRoleId}`, viewerRoleId, `allocation-viewer-${viewerRoleId}`])
    await pool.query("INSERT INTO public.workspace_users (workspace_id,user_id,role_id) VALUES ($1,$2,$3),($4,$2,$3),($1,$5,$6)",
      [workspaceId, editorId, editorRoleId, foreignWorkspaceId, viewerId, viewerRoleId])
    for (const [id, workspace, name, status] of [
      [cameraId, workspaceId, camera.name, "available"],
      [mixerId, workspaceId, mixer.name, "available"],
      [maintenanceId, workspaceId, "Repair camera", "maintenance"],
      [foreignId, foreignWorkspaceId, "Other workspace camera", "available"],
    ]) {
      await pool.query("INSERT INTO public.equipment (id,workspace_id,name,serial_number,category,status,location) VALUES ($1,$2,$3,$4,'camera',$5,'Store')",
        [id, workspace, name, `SERIAL-${id}`, status])
    }
  })

  afterAll(async () => {
    if (!pool) return
    await pool.query("DELETE FROM public.workspaces WHERE id=ANY($1::uuid[])", [[workspaceId, foreignWorkspaceId]])
    await pool.query('DELETE FROM moc_auth."user" WHERE id=ANY($1::uuid[])', [[editorId, viewerId]])
    await pool.query("DELETE FROM public.roles WHERE id=ANY($1::uuid[])", [[editorRoleId, viewerRoleId]])
    await pool.end()
  })

  beforeEach(async () => {
    await pool!.query("DELETE FROM public.booking_items WHERE equipment_id=ANY($1::uuid[])", [[cameraId, mixerId]])
  })

  test("staff see the requested gear and allocate inventory with serials and activity readback", async () => {
    const id = await createBooking()
    expect(await readBooking(id)).toMatchObject({ requestedEquipment: ["Camera", "Mixer"], otherEquipment: "Two microphone stands", items: [] })
    const allocated = await allocate(id, [cameraId], [])
    expect(allocated).toMatchObject({ requestedEquipment: ["Camera", "Mixer"], otherEquipment: "Two microphone stands" })
    expect(allocated.items).toHaveLength(1)
    expect(allocated.items[0]).toMatchObject({ equipmentId: cameraId, serialNumber: `SERIAL-${cameraId}`, equipmentName: camera.name })
    expect((await pool!.query("SELECT status FROM public.equipment WHERE id=$1", [cameraId])).rows[0].status).toBe("booked")
    await expect(allocate(id, [cameraId], [])).resolves.toMatchObject({ items: allocated.items })
    const activity = await pool!.query("SELECT event_type FROM public.item_activity WHERE item_id=$1 AND item_kind='booking' AND event_type='equipment_added'", [id])
    expect(activity.rows).toHaveLength(1)
    expect((await allocate(id, [], [cameraId])).items).toEqual([])
    expect((await pool!.query("SELECT status FROM public.equipment WHERE id=$1", [cameraId])).rows[0].status).toBe("available")
  })

  test("requested quantities persist, default to one for legacy rows and reach staff and tracking", async () => {
    const window = { checkedOutAt: new Date(Date.now() + 3_600_000).toISOString(), expectedReturnAt: new Date(Date.now() + 86_400_000).toISOString() }
    const submit = (data: Record<string, unknown>) => withActor({ userId: null, workspaceId: null, role: "moc_public" }, async db =>
      submissions.submitBooking.run({ db, userId: "", workspaceId: "" }, { workspaceId, data: { title: "Quantities", bookedBy: "Media team", otherEquipment: null, ...window, ...data } }) as Promise<{ bookingId: string; trackingCode: string }>)
    const created = await submit({ requestedEquipment: [" Camera ", "Mixer"], requestedEquipmentQuantities: { " Camera ": 2 } })
    expect(await readBooking(created.bookingId)).toMatchObject({ requestedEquipment: ["Camera", "Mixer"], requestedEquipmentQuantities: { Camera: 2, Mixer: 1 } })

    const store = getPublicSubmissionStore()
    const looked = await store.lookup(created.trackingCode)
    expect(looked).toMatchObject({ requestedEquipmentQuantities: { Camera: 2, Mixer: 1 } })

    const base = { title: "Quantities", bookedBy: "Media team", ...window, requestedEquipment: ["Camera", "Mixer"], otherEquipment: "" }
    const edited = await store.update(created.trackingCode, "booking", looked!.updatedAt, { ...base, requestedEquipmentQuantities: { Camera: 3, Mixer: 1 } })
    expect(edited.submission).toMatchObject({ requestedEquipmentQuantities: { Camera: 3, Mixer: 1 } })
    const activity = await pool!.query("SELECT changes FROM public.item_activity WHERE item_id=$1 AND item_kind='booking' AND event_type='updated'", [created.bookingId])
    expect(JSON.stringify(activity.rows)).toContain("requested_equipment_quantities")

    const kept = await store.update(created.trackingCode, "booking", edited.submission.updatedAt, { ...base, title: "Quantities kept" })
    expect(kept.submission).toMatchObject({ title: "Quantities kept", requestedEquipmentQuantities: { Camera: 3, Mixer: 1 } })
    const dropped = await store.update(created.trackingCode, "booking", kept.submission.updatedAt, { ...base, requestedEquipment: ["Mixer"] })
    expect(dropped.submission).toMatchObject({ requestedEquipment: ["Mixer"], requestedEquipmentQuantities: { Mixer: 1 } })
    await expect(store.update(created.trackingCode, "booking", dropped.submission.updatedAt, { ...base, requestedEquipment: ["Mixer"], requestedEquipmentQuantities: { Camera: 2 } })).rejects.toBeInstanceOf(SubmissionInvalidError)

    await expect(submit({ requestedEquipment: ["Camera"], requestedEquipmentQuantities: { Mixer: 2 } })).rejects.toThrow("Invalid requestedEquipmentQuantities")
    await expect(submit({ requestedEquipment: ["Camera"], requestedEquipmentQuantities: { Camera: 0 } })).rejects.toThrow("Invalid requestedEquipmentQuantities")
    await expect(submit({ requestedEquipment: ["Camera"], requestedEquipmentQuantities: { Camera: 100 } })).rejects.toThrow("Invalid requestedEquipmentQuantities")
    await expect(submit({ requestedEquipment: ["Camera"], requestedEquipmentQuantities: { Camera: 1.5 } })).rejects.toThrow("Invalid requestedEquipmentQuantities")
    await expect(withActor({ userId: null, workspaceId: null, role: "moc_public" }, db => db.query(
      "SELECT public.public_submit_booking_batch($1::uuid,'Bad','{}'::uuid[],'A',$2::timestamptz,$3::timestamptz,ARRAY['Camera'],NULL,'{\"Camera\":0}'::jsonb)",
      [workspaceId, window.checkedOutAt, window.expectedReturnAt]))).rejects.toMatchObject({ code: "23514" })

    const legacy = await withActor({ userId: null, workspaceId: null, role: "moc_public" }, async db => {
      const result = await db.query("SELECT public.public_submit_booking_batch($1::uuid,'Old client','{}'::uuid[],'A',$2::timestamptz,$3::timestamptz,ARRAY['Camera'],NULL) AS result", [workspaceId, window.checkedOutAt, window.expectedReturnAt])
      return result.rows[0].result as { booking_id: string }
    })
    expect(await readBooking(legacy.booking_id)).toMatchObject({ requestedEquipment: ["Camera"], requestedEquipmentQuantities: { Camera: 1 } })
    await pool!.query("UPDATE public.bookings SET requested_equipment_quantities='{}' WHERE id=$1", [legacy.booking_id])
    expect(await store.lookup((await readBooking(legacy.booking_id)).trackingCode)).toMatchObject({ requestedEquipmentQuantities: { Camera: 1 } })
  })

  test("the allocation function rejects read-only actors, foreign equipment, and maintenance equipment", async () => {
    const id = await createBooking()
    expect(bookings.setEquipment.permission).toBe("can_update")
    await expect(allocate(id, [cameraId], [], viewerId)).rejects.toMatchObject({ code: "42501" })
    await expect(allocate(id, [foreignId], [])).rejects.toMatchObject({ code: "23514" })
    await expect(allocate(id, [maintenanceId], [])).rejects.toMatchObject({ code: "23505" })
    expect((await readBooking(id)).items).toEqual([])
    await expect(allocate(randomUUID(), [cameraId], [])).rejects.toMatchObject({ status: 404 })
  })

  test("a stale allocation cannot replace another editor's selection", async () => {
    const id = await createBooking()
    await allocate(id, [cameraId], [])
    await expect(allocate(id, [mixerId], [])).rejects.toMatchObject({ code: "23505" })
    expect((await readBooking(id)).items.map(item => item.equipmentId)).toEqual([cameraId])
    await allocate(id, [], [cameraId])
  })

  test("a changed allocation advances the observed booking version before checkout", async () => {
    const id = await createBooking({ requestedEquipment: [camera.name], otherEquipment: null })
    const before = await readBooking(id)
    const allocated = await allocate(id, [cameraId], [])
    expect(allocated.updatedAt).not.toBe(before.updatedAt)
    await expect(status(id, "checked_out", before.updatedAt)).rejects.toMatchObject({ status: 409, code: "stale_booking" })
    expect(await allocate(id, [cameraId], [])).toEqual(allocated)
    await expect(status(id, "checked_out", allocated.updatedAt)).resolves.toMatchObject({ status: "checked_out", items: allocated.items, handoverShortages: [] })
  })

  test("competing bookings cannot allocate the same inventory item", async () => {
    const firstId = await createBooking()
    const secondId = await createBooking()
    const results = await Promise.allSettled([allocate(firstId, [cameraId], []), allocate(secondId, [cameraId], [])])
    expect(results.filter(result => result.status === "fulfilled")).toHaveLength(1)
    expect(results.filter(result => result.status === "rejected")).toHaveLength(1)
    const selected = await pool!.query("SELECT booking_id FROM public.booking_items WHERE equipment_id=$1", [cameraId])
    expect(selected.rows).toHaveLength(1)
  })

  test("a full stale edit cannot undo a later checkout and keeps the complete server version", async () => {
    const stale = await seedAllocatedBooking()
    const { id } = stale
    expect(stale.updatedAt).toMatch(/\.\d{6}Z$/)
    const checkedOut = await status(id, "checked_out")
    expect(checkedOut.status).toBe("checked_out")
    expect(checkedOut.updatedAt).not.toBe(stale.updatedAt)
    await expect(update({ ...stale, bookedBy: "Second editor" })).rejects.toMatchObject({ status: 409, code: "stale_booking" })
    expect(await readBooking(id)).toEqual(checkedOut)
    const saved = await update({ ...checkedOut, bookedBy: "Second editor" })
    expect(saved).toMatchObject({ bookedBy: "Second editor", status: "checked_out", checkedOutDate: checkedOut.checkedOutDate })
    await expect(update({ ...saved, updatedAt: undefined })).rejects.toThrow("Invalid updatedAt")
  })

  test("the staff editing and board paths check out overdue bookings without changing their plan", async () => {
    const detail = await seedOverdueBooking()
    const board = await seedOverdueBooking(mixer)
    const edited = await update({ ...detail, status: "checked_out" })
    const moved = await status(board.id, "checked_out", board.updatedAt)
    for (const [original, checkedOut] of [[detail, edited], [board, moved]]) {
      expect(checkedOut).toMatchObject({
        status: "checked_out", checkedOutDate: original.checkedOutDate, expectedReturnAt: original.expectedReturnAt,
        duration: original.duration, actualCheckedOutAt: expect.any(String),
      })
      expect(Date.parse(checkedOut.actualCheckedOutAt!)).toBeGreaterThan(Date.parse(original.expectedReturnAt))
    }
  })

  test("the Telegram worker checks out an overdue booking and preserves the scheduled dates after return", async () => {
    const plan = await seedOverdueBooking()
    const checkout = await withActor({ userId: null, workspaceId: null, role: "moc_worker" }, async db => {
      await expect(applyTelegramAction({ telegramUserId, entityType: "booking", entityId: plan.id, action: "check_out" }))
        .resolves.toMatchObject({ ok: true, previousStatus: "booked", status: "checked_out" })
      const checkedOut = await readBooking(plan.id)
      await expect(applyTelegramAction({ telegramUserId, entityType: "booking", entityId: plan.id, action: "return" }, db))
        .resolves.toMatchObject({ ok: true, previousStatus: "checked_out", status: "returned" })
      return checkedOut
    })
    expect(Date.parse(checkout.actualCheckedOutAt!)).toBeGreaterThan(Date.parse(plan.expectedReturnAt))
    const returned = await readBooking(plan.id)
    expect(returned).toMatchObject({
      status: "returned", checkedOutDate: plan.checkedOutDate, expectedReturnAt: plan.expectedReturnAt,
      actualCheckedOutAt: checkout.actualCheckedOutAt, returnedDate: expect.any(String),
    })
    expect(returned.returnedDate! > checkout.actualCheckedOutAt!).toBe(true)
  })

  test("a stale board checkout cannot erase the latest return and a current no-op preserves its version", async () => {
    const first = await seedAllocatedBooking()
    const { id } = first
    const checkout = await status(id, "checked_out", first.updatedAt)
    const returned = await status(id, "returned", checkout.updatedAt)
    expect(returned.returnedDate).not.toBeNull()
    await expect(status(id, "checked_out", first.updatedAt)).rejects.toMatchObject({ status: 409, code: "stale_booking" })
    await expect(status(id, "returned", checkout.updatedAt)).rejects.toMatchObject({ status: 409, code: "stale_booking" })
    expect(await status(id, "returned", returned.updatedAt)).toEqual(returned)
    expect(await readBooking(id)).toEqual(returned)
  })

  test("a proposed invalid plan still fails atomically when the full save also checks out", async () => {
    const plan = await seedOverdueBooking()
    await expect(update({ ...plan, status: "checked_out", expectedReturnAt: plan.checkedOutDate })).rejects.toThrow("Expected return must be after checkout")
    expect(await readBooking(plan.id)).toEqual(plan)
  })

  test("reactivation rejects gear in another active booking through either status entry point", async () => {
    const id = await createBooking()
    await allocate(id, [cameraId], [])
    const returned = await status(id, "returned")
    expect(returned.returnedDate).not.toBeNull()
    const secondId = await createBooking()
    await allocate(secondId, [cameraId], [])
    await expect(status(id, "booked")).rejects.toMatchObject({ code: "23505" })
    await expect(update({ ...returned, status: "checked_out" })).rejects.toMatchObject({ code: "23505" })
    expect(await readBooking(id)).toEqual(returned)
    await allocate(secondId, [], [cameraId])
    const reactivated = await status(id, "booked")
    expect(reactivated).toMatchObject({ status: "booked", returnedDate: null })
    expect(reactivated.items[0].equipmentId).toBe(cameraId)
    expect((await pool!.query("SELECT status FROM public.equipment WHERE id=$1", [cameraId])).rows[0].status).toBe("booked")
  })

  test("opposing reactivations of historical allocations serialize on inventory locks", async () => {
    const intent = { requestedEquipment: [camera.name, mixer.name], otherEquipment: null }
    const first = await createBooking(intent)
    await allocate(first, [cameraId, mixerId], [])
    await status(first, "returned")
    const second = await createBooking(intent)
    await allocate(second, [mixerId, cameraId], [])
    await status(second, "archived")
    const results = await Promise.allSettled([status(first, "booked"), status(second, "checked_out")])
    expect(results.filter(result => result.status === "fulfilled")).toHaveLength(1)
    const failed = results.find(result => result.status === "rejected")
    expect(failed).toMatchObject({ reason: { code: "23505" } })
    const active = await pool!.query("SELECT count(*)::int AS count FROM public.bookings WHERE id=ANY($1::uuid[]) AND status IN ('booked','checked_out')", [[first, second]])
    expect(active.rows[0].count).toBe(1)
  })

  test("invalid date changes roll back", async () => {
    const id = await createBooking()
    const booking = await readBooking(id)
    await expect(update({ ...booking, expectedReturnAt: new Date(Date.parse(booking.checkedOutDate) - 1).toISOString() })).rejects.toThrow("Expected return must be after checkout")
    expect(await readBooking(id)).toEqual(booking)
  })

  test("tracking retains blank legacy intent only while a real allocation exists", async () => {
    const id = await createBooking()
    const allocated = await allocate(id, [cameraId], [])
    const store = getPublicSubmissionStore()
    const data = {
      title: "Corrected legacy booking", bookedBy: allocated.bookedBy,
      checkedOutAt: allocated.checkedOutDate, expectedReturnAt: allocated.expectedReturnAt,
      requestedEquipment: [], otherEquipment: "",
    }

    const original = await store.lookup(allocated.trackingCode)
    await expect(store.update(allocated.trackingCode, "booking", original!.updatedAt, data)).rejects.toBeInstanceOf(SubmissionInvalidError)

    await pool!.query("UPDATE public.bookings SET requested_equipment='{}', other_equipment='' WHERE id=$1", [id])
    const legacy = await store.lookup(allocated.trackingCode)
    const edited = await store.update(allocated.trackingCode, "booking", legacy!.updatedAt, data)
    expect(edited.submission).toMatchObject({ title: data.title, requestedEquipment: [], otherEquipment: "", items: legacy!.items })
    const saved = await pool!.query("SELECT other_equipment FROM public.bookings WHERE id=$1", [id])
    expect(saved.rows[0].other_equipment).toBe("")

    await allocate(id, [], [cameraId])
    const unallocated = await store.lookup(allocated.trackingCode)
    await expect(store.update(allocated.trackingCode, "booking", unallocated!.updatedAt, { ...data, title: "Another title" })).rejects.toBeInstanceOf(SubmissionInvalidError)
    const restored = await allocate(id, [cameraId], [])
    await expect(status(id, "checked_out", restored.updatedAt)).resolves.toMatchObject({
      requestedEquipment: [], status: "checked_out", handoverShortages: [], items: restored.items,
    })
  })

  test("a historical receipt replays without changing the booking or staff allocation", async () => {
    const id = await createBooking()
    const allocated = await allocate(id, [cameraId], [])
    const submissionId = randomUUID()
    const data = {
      title: allocated.title, bookedBy: allocated.bookedBy, equipmentIds: [cameraId],
      checkedOutAt: allocated.checkedOutDate, expectedReturnAt: allocated.expectedReturnAt,
      requestedEquipment: allocated.requestedEquipment, otherEquipment: allocated.otherEquipment,
    }
    const receipt = { booking_id: id, tracking_code: allocated.trackingCode, title: allocated.title }
    await pool!.query(`INSERT INTO moc_private.public_submission_receipts (workspace_id, kind, submission_id, booking_id, payload_hash, receipt)
      VALUES ($1, 'booking', $2, $3, sha256(convert_to(($4::jsonb)::text, 'UTF8')), $5)`, [workspaceId, submissionId, id, data, receipt])

    await expect(withActor({ userId: null, workspaceId: null, role: "moc_public" }, async db =>
      submissions.submitBooking.run({ db, userId: "", workspaceId: "" }, { workspaceId, submissionId, data }),
    )).resolves.toEqual({ bookingId: id, trackingCode: allocated.trackingCode, title: allocated.title, detailsChanged: false })
    expect(await readBooking(id)).toEqual(allocated)
  })

  test("an unrelated edit of a legacy invalid range remains possible while new date writes are checked", async () => {
    const id = await createBooking()
    const client = await pool!.connect()
    try {
      await client.query("BEGIN")
      await client.query("SET LOCAL session_replication_role = replica")
      await client.query("UPDATE public.bookings SET expected_return_at=checked_out_at - interval '1 minute' WHERE id=$1", [id])
      await client.query("COMMIT")
    } catch (error) {
      await client.query("ROLLBACK")
      throw error
    } finally {
      client.release()
    }
    const legacy = await readBooking(id)
    await expect(update({ ...legacy, bookedBy: "Corrected requester" })).resolves.toMatchObject({ bookedBy: "Corrected requester" })
    await expect(pool!.query(
      "INSERT INTO public.bookings (workspace_id,tracking_code,title,booked_by,checked_out_at,expected_return_at) VALUES ($1,$2,'Invalid new booking','Requester',now(),now()-interval '1 hour')",
      [workspaceId, `invalid-${randomUUID()}`],
    )).rejects.toThrow("Expected return must be after checkout")
  })
})
