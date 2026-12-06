import { afterAll, beforeAll, describe, expect, test } from "vitest"
import { randomUUID } from "node:crypto"
import { Pool } from "pg"
import { withActor } from "@moc/backend/database"
import type { Request } from "@moc/types/requests"
import { getBookingFulfillment, type Booking } from "@moc/types/equipment"
import type { PlatformOperation } from "../../../../../apps/api/server/platform/context"
import { platformFailure } from "../../../../../apps/api/server/platform/errors"
import { operations as equipmentOperations } from "../../../../../apps/api/server/platform/equipment"
import { operations as bookingOperations } from "../../../../../apps/api/server/platform/bookings"
import { operations as venueOperations } from "../../../../../apps/api/server/platform/venues"
import { operations as venueBookingOperations } from "../../../../../apps/api/server/platform/venue-bookings"
import { operations as publicOperations } from "../../../../../apps/api/server/platform/public"
import { operations as requestOperations } from "../../../../../apps/api/server/platform/requests"
import { operations as checklistOperations } from "../../../../../apps/api/server/platform/checklists"

const databaseUrl = process.env.MOC_TEST_DATABASE_URL
const suite = databaseUrl ? describe : describe.skip
const pool = databaseUrl ? new Pool({ connectionString: databaseUrl }) : null
const userId = randomUUID()
const workspaceId = randomUUID()
const foreignRequestWorkspaceId = randomUUID()
const requestEditorId = randomUUID()
const requestEditorRoleId = randomUUID()
const venueId = randomUUID()
const eventId = randomUUID()
const equipmentId = randomUUID()
const bookingId = randomUUID()
const recurringBookingId = randomUUID()
const competingVenueBookingId = randomUUID()

async function runOperation<T>(operation: PlatformOperation, input: unknown, actorId = userId): Promise<T> {
  if (!pool) throw new Error("MOC_TEST_DATABASE_URL is required")
  return withActor({ userId: actorId, workspaceId, role: "moc_app" }, async (db) => operation.run({ db, userId: actorId, workspaceId }, input) as Promise<T>)
}

async function runPublicOperation<T>(operation: PlatformOperation, input: unknown): Promise<T> {
  if (!pool) throw new Error("MOC_TEST_DATABASE_URL is required")
  return withActor({ userId: null, workspaceId: null, role: "moc_public" }, async (db) => operation.run({ db, userId: "", workspaceId: "" }, input) as Promise<T>)
}

async function createFulfillmentBooking(labels: string[], quantities: Record<string, number>, equipmentNames: string[], otherEquipment?: string): Promise<Booking> {
  const id = randomUUID()
  await pool!.query(`INSERT INTO public.bookings (id,workspace_id,tracking_code,title,booked_by,checked_out_at,expected_return_at,status,requested_equipment,requested_equipment_quantities,other_equipment)
    VALUES ($1,$2,$3,'Handover fixture','Requester',now(),now() + interval '1 day','booked',$4,$5,$6)`,
  [id, workspaceId, `TASK6-${id}`, labels, quantities, otherEquipment ?? null])
  for (const name of equipmentNames) {
    const equipment = randomUUID()
    await pool!.query("INSERT INTO public.equipment (id,workspace_id,name,serial_number,category,location) VALUES ($1,$2,$3,$1::uuid::text,'camera','Studio')", [equipment, workspaceId, name])
    await pool!.query("INSERT INTO public.booking_items (booking_id,equipment_id) VALUES ($1,$2)", [id, equipment])
  }
  return runOperation(bookingOperations.getById, { id })
}

suite("Task 6 operations against the local Neon PostgreSQL schema", () => {
  beforeAll(async () => {
    if (!pool) return
    process.env.DATABASE_URL = databaseUrl
    await pool.query("INSERT INTO moc_auth.\"user\" (id,name,email) VALUES ($1,'Task 6 Test',$2)", [userId, `task6-${userId}@example.test`])
    await pool.query("INSERT INTO public.users (id,name,surname,email) VALUES ($1,'Task 6','Tester',$2)", [userId, `task6-${userId}@example.test`])
    await pool.query("INSERT INTO public.workspaces (id,name,slug) VALUES ($1,$2,$3)", [workspaceId, `Task 6 ${workspaceId}`, `task-6-${workspaceId}`])
    await pool.query("INSERT INTO public.workspace_users (workspace_id,user_id,role_id) SELECT $1,$2,id FROM public.roles WHERE name='admin'", [workspaceId, userId])
    await pool.query("INSERT INTO public.venues (id,workspace_id,name,description) VALUES ($1,$2,'Integration Hall','Live test venue')", [venueId, workspaceId])
    await pool.query("INSERT INTO public.venue_events (id,workspace_id,name,description) VALUES ($1,$2,'Integration Workshop','Live test event')", [eventId, workspaceId])
    await pool.query("INSERT INTO public.equipment (id,workspace_id,name,serial_number,category,location) VALUES ($1,$2,'Integration Camera',$3,'camera','Studio')", [equipmentId, workspaceId, `TASK6-${equipmentId}`])
    await pool.query(`INSERT INTO public.bookings (id,workspace_id,tracking_code,title,booked_by,checked_out_at,expected_return_at,status)
      VALUES ($1,$2,$3,'Batch equipment booking','Requester',now() - interval '1 hour',now() + interval '1 day','booked')`, [bookingId, workspaceId, `TASK6-${bookingId}`])
    await pool.query("INSERT INTO public.booking_items (booking_id,equipment_id) VALUES ($1,$2)", [bookingId, equipmentId])

    const start = new Date(Date.now() + 86_400_000).toISOString()
    const end = new Date(Date.now() + 86_400_000 + 3_600_000).toISOString()
    await pool.query(`INSERT INTO public.venue_bookings
      (id,workspace_id,venue_id,event_id,tracking_code,title,requested_by,status,starts_at,ends_at,recurrence,cancelled_at)
      VALUES ($1,$2,$3,$4,$5,'Recurring workshop','Requester','cancelled',$6,$7,
        '{"custom":false,"frequency":"week","interval":1,"weekdays":[2],"end":{"type":"count","count":2}}'::jsonb,now())`,
    [recurringBookingId, workspaceId, venueId, eventId, `TASK6-${recurringBookingId}`, start, end])
    await pool.query(`INSERT INTO public.venue_booking_slots (venue_booking_id,venue_id,occurrence_index,slot_start,slot_end,active)
      VALUES ($1,$2,0,$3,$4,false)`, [recurringBookingId, venueId, start, end])
    await pool.query(`INSERT INTO public.venue_bookings
      (id,workspace_id,venue_id,event_id,tracking_code,title,requested_by,status,starts_at,ends_at)
      VALUES ($1,$2,$3,$4,$5,'Competing workshop','Requester','auto',$6,$7)`,
    [competingVenueBookingId, workspaceId, venueId, eventId, `TASK6-${competingVenueBookingId}`, start, end])
    await pool.query(`INSERT INTO public.venue_booking_slots (venue_booking_id,venue_id,occurrence_index,slot_start,slot_end)
      VALUES ($1,$2,0,$3,$4)`, [competingVenueBookingId, venueId, start, end])
  })

  afterAll(async () => {
    if (!pool) return
    await pool.query("DELETE FROM public.workspaces WHERE id=ANY($1::uuid[])", [[workspaceId, foreignRequestWorkspaceId]])
    await pool.query("DELETE FROM moc_auth.\"user\" WHERE id=ANY($1::uuid[])", [[userId, requestEditorId]])
    await pool.query("DELETE FROM public.roles WHERE id=$1", [requestEditorRoleId])
    await pool.end()
  })

  test("checkout requires a versioned approval for shortages and retains one handover across retries and return", async () => {
    const booking = await createFulfillmentBooking(["Camera", "Projector"], { Camera: 2 }, ["CAMERA", "Mirrorless body"])
    const id = booking.id
    const normalCheckout = { id, status: "checked_out", expectedUpdatedAt: booking.updatedAt }
    const shortages = getBookingFulfillment(booking).shortages
    expect(shortages).toEqual([{ target: "Camera", requested: 2, allocated: 1 }, { target: "Projector", requested: 1, allocated: 0 }])
    await expect(runOperation(bookingOperations.updateStatus, normalCheckout)).rejects.toMatchObject({ code: "MB001" })
    await expect(runOperation(bookingOperations.update, { booking: { ...booking, status: "checked_out", handoverShortages: shortages } })).rejects.toMatchObject({ code: "MB001" })

    const staleApproval = { id, expectedUpdatedAt: booking.updatedAt, shortages }
    const substitute = booking.items.find(item => item.equipmentName === "Mirrorless body")!
    const substituted = await runOperation<Booking>(bookingOperations.setSubstitution, { id, itemId: substitute.id, target: "Camera", expectedUpdatedAt: booking.updatedAt })
    expect(substituted.items.find(item => item.id === substitute.id)).toMatchObject({ substitution: "Camera" })
    await expect(runOperation(bookingOperations.approvePartialCheckout, staleApproval)).rejects.toMatchObject({ code: "MB003" })
    await expect(runOperation(bookingOperations.approvePartialCheckout, { ...staleApproval, expectedUpdatedAt: substituted.updatedAt })).rejects.toMatchObject({ code: "MB001" })
    const remaining = getBookingFulfillment(substituted).shortages
    expect(remaining).toEqual([{ target: "Projector", requested: 1, allocated: 0 }])
    const approval = { id, expectedUpdatedAt: substituted.updatedAt, shortages: remaining }
    await expect(runOperation(bookingOperations.approvePartialCheckout, approval, randomUUID())).rejects.toMatchObject({ code: "42501" })
    const directlyMatched = booking.items.find(item => item.equipmentName === "CAMERA")!
    await pool!.query("UPDATE public.equipment SET name='Renamed body' WHERE id=$1", [directlyMatched.equipmentId])
    await expect(runOperation(bookingOperations.approvePartialCheckout, approval)).rejects.toMatchObject({ code: "MB001" })
    await pool!.query("UPDATE public.equipment SET name='CAMERA' WHERE id=$1", [directlyMatched.equipmentId])
    const [first, replay] = await Promise.all([runOperation<Booking>(bookingOperations.approvePartialCheckout, approval), runOperation<Booking>(bookingOperations.approvePartialCheckout, approval)])
    expect(first).toMatchObject({ status: "checked_out", handoverShortages: remaining, actualCheckedOutAt: expect.any(String) })
    expect(replay).toEqual(first)
    expect(first.items).toHaveLength(2)

    const returned = await runOperation<Booking>(bookingOperations.updateStatus, { id, status: "returned", expectedUpdatedAt: first.updatedAt })
    expect(returned).toMatchObject({ status: "returned", handoverShortages: remaining })
    const reinstated = await runOperation<Booking>(bookingOperations.update, { booking: { ...returned, status: "checked_out", returnedDate: null } })
    expect(reinstated).toMatchObject({ status: "checked_out", handoverShortages: remaining, actualCheckedOutAt: first.actualCheckedOutAt })
    const rebooked = await runOperation<Booking>(bookingOperations.updateStatus, { id, status: "booked", expectedUpdatedAt: reinstated.updatedAt })
    expect(rebooked.handoverShortages).toBeUndefined()
    await expect(runOperation(bookingOperations.approvePartialCheckout, approval)).rejects.toMatchObject({ code: "MB003" })
    await expect(runOperation(bookingOperations.updateStatus, { id, status: "checked_out", expectedUpdatedAt: rebooked.updatedAt })).rejects.toMatchObject({ code: "MB001" })
  })

  test("matching allocation and an explicit free-text substitution allow full checkout", async () => {
    const booking = await createFulfillmentBooking(["Camera"], {}, ["camera", "Portable LED"], "Light for backstage")
    const light = booking.items.find(item => item.equipmentName === "Portable LED")!
    const set = await runOperation<Booking>(bookingOperations.setSubstitution, { id: booking.id, itemId: light.id, target: "", expectedUpdatedAt: booking.updatedAt })
    expect(getBookingFulfillment(set).shortages).toEqual([])
    const cleared = await runOperation<Booking>(bookingOperations.setSubstitution, { id: booking.id, itemId: light.id, target: null, expectedUpdatedAt: set.updatedAt })
    expect(getBookingFulfillment(cleared).shortageCount).toBe(1)
    const restored = await runOperation<Booking>(bookingOperations.setSubstitution, { id: booking.id, itemId: light.id, target: "", expectedUpdatedAt: cleared.updatedAt })
    const checkedOut = await runOperation<Booking>(bookingOperations.updateStatus, { id: booking.id, status: "checked_out", expectedUpdatedAt: restored.updatedAt })
    expect(checkedOut).toMatchObject({ status: "checked_out", handoverShortages: [] })
  })

  test("an allocation is still required and maintenance cannot be accepted as part of a handover", async () => {
    const empty = await createFulfillmentBooking(["Camera"], {}, [])
    await expect(runOperation(bookingOperations.approvePartialCheckout, { id: empty.id, expectedUpdatedAt: empty.updatedAt, shortages: getBookingFulfillment(empty).shortages })).rejects.toMatchObject({ code: "MB002" })
    const booking = await createFulfillmentBooking(["Camera"], {}, ["Camera"])
    await pool!.query("UPDATE public.equipment SET status='maintenance' WHERE id=$1", [booking.items[0].equipmentId])
    await expect(runOperation(bookingOperations.updateStatus, { id: booking.id, expectedUpdatedAt: booking.updatedAt, status: "checked_out" })).rejects.toMatchObject({ code: "MB002" })
    const latest = await runOperation<Booking>(bookingOperations.getById, { id: booking.id })
    expect(latest.items[0].unavailableForCheckout).toBe(true)
    expect(latest.status).toBe("booked")
  })

  test("equipment list and booking status updates preserve trigger-derived inventory status", async () => {
    const equipment = await runOperation<Array<{ id: string; status: string; bookedBy: string | null }>>(equipmentOperations.list, null)
    expect(equipment.find((item) => item.id === equipmentId)).toMatchObject({ status: "booked", bookedBy: "Requester" })

    const booking = await runOperation<{ updatedAt: string }>(bookingOperations.getById, { id: bookingId })
    const checkout = await runOperation<{ updatedAt: string }>(bookingOperations.updateStatus, { id: bookingId, status: "checked_out", expectedUpdatedAt: booking.updatedAt })
    const checkedOut = await pool!.query("SELECT status FROM public.equipment WHERE id=$1", [equipmentId])
    expect(checkedOut.rows[0].status).toBe("booked_out")

    await runOperation(bookingOperations.updateStatus, { id: bookingId, status: "archived", expectedUpdatedAt: checkout.updatedAt })
    const archived = await pool!.query("SELECT status FROM public.equipment WHERE id=$1", [equipmentId])
    expect(archived.rows[0].status).toBe("available")
  })

  test("venue and event operations return domain models and respect booking foreign keys", async () => {
    const venues = await runOperation<Array<{ id: string; description: string | null }>>(venueOperations.list, null)
    const events = await runOperation<Array<{ id: string; description: string | null }>>(venueOperations.listEvents, null)
    expect(venues.find((venue) => venue.id === venueId)?.description).toBe("Live test venue")
    expect(events.find((event) => event.id === eventId)?.description).toBe("Live test event")
  })

  test("recurring venue restore loses atomically when another booking owns its slot", async () => {
    const observed = await runOperation<{ updatedAt: string }>(venueBookingOperations.getById, { id: recurringBookingId })
    await expect(runOperation(venueBookingOperations.restore, { id: recurringBookingId, expectedUpdatedAt: observed.updatedAt })).rejects.toMatchObject({ status: 409, code: "conflict" })
    const states = await pool!.query(`SELECT b.status, s.active FROM public.venue_bookings b
      JOIN public.venue_booking_slots s ON s.venue_booking_id=b.id WHERE b.id=$1`, [recurringBookingId])
    expect(states.rows).toEqual([{ status: "cancelled", active: false }])
    const listing = await runOperation<Array<{ id: string; recurrence: { frequency: string }; occurrences: unknown[] }>>(venueBookingOperations.list, null)
    const restored = listing.find((booking) => booking.id === recurringBookingId)
    expect(restored?.recurrence.frequency).toBe("week")
    expect(restored?.occurrences).toHaveLength(1)
  })

  test("inactive venues leave history intact and return to public booking after reactivation", async () => {
    const date = new Date(Date.now() + 4 * 86_400_000).toISOString().slice(0, 10)
    const activeSlots = await runPublicOperation<Array<{ slotStart: string | Date; available: boolean }>>(publicOperations.getVenueAvailability, { workspaceId, venueId, date })
    const availableSlot = activeSlots.find((slot) => slot.available)
    expect(availableSlot).toBeDefined()
    const slotStart = new Date(availableSlot!.slotStart).toISOString()

    const existing = await pool!.query("SELECT id,status,starts_at FROM public.venue_bookings WHERE venue_id=$1 ORDER BY id", [venueId])
    await runOperation(venueOperations.setActive, { id: venueId, active: false })

    const publicVenues = await runPublicOperation<Array<{ id: string }>>(publicOperations.listVenues, { workspaceId })
    const inactiveSlots = await runPublicOperation<unknown[]>(publicOperations.getVenueAvailability, { workspaceId, venueId, date })
    expect(publicVenues.some((venue) => venue.id === venueId)).toBe(false)
    expect(inactiveSlots).toEqual([])
    await expect(runPublicOperation(publicOperations.submitVenueBooking, { workspaceId, data: {
      venueId, requestedBy: "Inactive venue test", slotStarts: [slotStart], eventId: null,
      eventOther: "Integration workshop", recurrence: null,
    } })).rejects.toMatchObject({ code: "MV002" })

    expect((await pool!.query("SELECT id,status,starts_at FROM public.venue_bookings WHERE venue_id=$1 ORDER BY id", [venueId])).rows).toEqual(existing.rows)
    await runOperation(venueOperations.setActive, { id: venueId, active: true })

    const reactivatedVenues = await runPublicOperation<Array<{ id: string }>>(publicOperations.listVenues, { workspaceId })
    const reactivatedSlots = await runPublicOperation<Array<{ slotStart: string | Date; available: boolean }>>(publicOperations.getVenueAvailability, { workspaceId, venueId, date })
    expect(reactivatedVenues.some((venue) => venue.id === venueId)).toBe(true)
    expect(reactivatedSlots.some((slot) => slot.available)).toBe(true)

    const booking = await runPublicOperation<{ id: string; trackingCode: string }>(publicOperations.submitVenueBooking, { workspaceId, data: {
      venueId, requestedBy: "Reactivated venue test", slotStarts: [slotStart], eventId: null,
      eventOther: "Integration workshop", recurrence: null,
    } })
    expect(booking.trackingCode).toMatch(/^VEN-/)
    const after = await pool!.query("SELECT id,status,starts_at FROM public.venue_bookings WHERE id=ANY($1::uuid[]) ORDER BY id", [existing.rows.map((row) => row.id)])
    expect(after.rows).toEqual(existing.rows)
  })

  test("operation SQL cannot read another workspace by supplying its id", async () => {
    const foreignWorkspaceId = randomUUID()
    await pool!.query("INSERT INTO public.workspaces (id,name,slug) VALUES ($1,$2,$3)", [foreignWorkspaceId, `Foreign ${foreignWorkspaceId}`, `foreign-${foreignWorkspaceId}`])
    const foreignVenueId = randomUUID()
    await pool!.query("INSERT INTO public.venues (id,workspace_id,name) VALUES ($1,$2,'Foreign venue')", [foreignVenueId, foreignWorkspaceId])
    const visible = await runOperation<Array<{ id: string }>>(venueOperations.list, { workspaceId: foreignWorkspaceId })
    expect(visible.some((venue) => venue.id === foreignVenueId)).toBe(false)
    await pool!.query("DELETE FROM public.workspaces WHERE id=$1", [foreignWorkspaceId])
  })

  test("public booking creation saves equipment intent without allocating inventory", async () => {
    const title = `Equipment request ${randomUUID()}`
    const data = {
      title,
      bookedBy: "Batch requester",
      checkedOutAt: new Date(Date.now() + 3_600_000).toISOString(),
      expectedReturnAt: new Date(Date.now() + 86_400_000).toISOString(),
      requestedEquipment: [" tripod ", "camera", "camera"],
      otherEquipment: null,
    }
    const result = await runPublicOperation<{ bookingId: string; trackingCode: string; title: string }>(publicOperations.submitBooking, {
      workspaceId, data,
    })
    const persisted = await pool!.query("SELECT status, requested_equipment, other_equipment FROM public.bookings WHERE id=$1", [result.bookingId])
    const items = await pool!.query("SELECT equipment_id FROM public.booking_items WHERE booking_id=$1", [result.bookingId])
    expect(result).toMatchObject({ title, trackingCode: expect.stringMatching(/^BKG-/) })
    expect(persisted.rows[0]).toMatchObject({ status: "booked", requested_equipment: ["camera", "tripod"], other_equipment: null })
    expect(items.rows).toEqual([])
  })

  test("a request editor without create permission can save only existing requests in the selected workspace", async () => {
    const requestId = randomUUID()
    const foreignRequestId = randomUUID()
    const missingRequestId = randomUUID()
    const originalCreatedAt = "2020-01-01T00:00:00.000Z"
    const dueDate = new Date(Date.now() + 86_400_000).toISOString()
    const editorEmail = `request-editor-${requestEditorId}@example.test`
    await pool!.query('INSERT INTO moc_auth."user" (id,name,email) VALUES ($1,\'Request Editor\',$2)', [requestEditorId, editorEmail])
    await pool!.query("INSERT INTO public.users (id,name,surname,email) VALUES ($1,'Request','Editor',$2)", [requestEditorId, editorEmail])
    await pool!.query("INSERT INTO public.roles (id,name,can_read,can_update) VALUES ($1,$2,true,true)", [requestEditorRoleId, `request-editor-${requestEditorRoleId}`])
    await pool!.query("INSERT INTO public.workspaces (id,name,slug) VALUES ($1,$2,$2)", [foreignRequestWorkspaceId, `foreign-requests-${foreignRequestWorkspaceId}`])
    // Membership in both workspaces makes the operation's selected-workspace filter observable under RLS.
    await pool!.query("INSERT INTO public.workspace_users (workspace_id,user_id,role_id) VALUES ($1,$3,$4),($2,$3,$4)", [workspaceId, foreignRequestWorkspaceId, requestEditorId, requestEditorRoleId])
    await pool!.query("INSERT INTO public.request_categories (workspace_id,key,name) VALUES ($1,'edit_fixture','Verified request category')", [workspaceId])
    await pool!.query(`INSERT INTO public.requests
      (id,workspace_id,title,category,created_at,updated_at,due_date,requested_by,who,what,when_text,where_text,why,how)
      VALUES ($1,$2,'Local request','event',$5,$5,$6,'Requester','','','','','',''),
             ($3,$4,'Foreign request','event',$5,$5,$6,'Requester','','','','','','')`,
    [requestId, workspaceId, foreignRequestId, foreignRequestWorkspaceId, originalCreatedAt, dueDate])

    const request: Request = {
      id: requestId,
      title: "Edited integration request",
      status: "in_progress",
      category: "edit_fixture",
      categoryName: "Stale category label",
      createdAt: "1990-01-01T00:00:00.000Z",
      updatedAt: originalCreatedAt,
      dueDate,
      requestedBy: "Task 6 Tester",
      who: "Production team",
      what: "Venue preparation",
      when: "Tomorrow",
      where: "Integration Hall",
      why: "Integration test",
      how: "Run test",
      flow: undefined,
    }
    const saved = await runOperation<Request>(requestOperations.save, { request }, requestEditorId)
    expect(saved).toMatchObject({ id: requestId, title: request.title, status: request.status, categoryName: "Verified request category", createdAt: originalCreatedAt })
    expect(Date.parse(saved.updatedAt)).toBeGreaterThan(Date.parse(originalCreatedAt))
    for (const id of [foreignRequestId, missingRequestId]) {
      const failure = await runOperation(requestOperations.save, { request: { ...request, id, category: "event" } }, requestEditorId).catch(platformFailure)
      expect(failure).toMatchObject({ status: 404, code: "not_found" })
    }
    const untouched = await pool!.query("SELECT id,title FROM public.requests WHERE id=ANY($1::uuid[])", [[foreignRequestId, missingRequestId]])
    expect(untouched.rows).toEqual([{ id: foreignRequestId, title: "Foreign request" }])
  })

  test("checklist save applies nested structure through the database RPC", async () => {
    const now = new Date().toISOString()
    const checklistId = randomUUID()
    const itemId = randomUUID()
    const sectionId = randomUUID()
    const checklist = {
      id: checklistId,
      kind: "instance",
      name: "Integration checklist",
      description: "Persisted structure",
      scheduledAt: now,
      requestId: undefined,
      items: [{ id: randomUUID(), label: "Confirm details", checked: false }],
      sections: [{ id: sectionId, name: "Preparation", items: [{ id: itemId, label: "Book venue", checked: true }] }],
      createdAt: now,
      updatedAt: now,
    }
    const savedChecklist = await runOperation<{ id: string; requestId?: string; sections: Array<{ id: string; items: Array<{ id: string; checked: boolean }> }> }>(checklistOperations.save, { checklist })
    expect(savedChecklist).toMatchObject({ id: checklistId, sections: [{ id: sectionId, items: [{ id: itemId, checked: true }] }] })
  })

  test("concurrent request saves check the exact server version before changing any fields", async () => {
    const id = randomUUID()
    await pool!.query(`INSERT INTO public.requests
      (id,workspace_id,title,category,created_at,updated_at,due_date,requested_by,who,what,when_text,where_text,why,how)
      VALUES ($1,$2,'Concurrent request','event','2020-01-01','2020-01-01T00:00:00.123456Z','2027-01-01','Requester','','','','','','')`, [id, workspaceId])
    const original = await runOperation<Request>(requestOperations.getById, { id })
    expect(original.updatedAt).toBe("2020-01-01T00:00:00.123456Z")
    const equivalentVersion = await runOperation<Request>(requestOperations.save, { request: { ...original, updatedAt: "2020-01-01T02:00:00.123456+02:00" } })
    expect(equivalentVersion).toEqual(original)
    await expect(runOperation(requestOperations.save, { request: { ...original, updatedAt: "2020-01-01T00:00:00.123Z", title: "Rounded version" } })).rejects.toMatchObject({ status: 409, code: "stale_request" })
    const edits: Request[] = [
      { ...original, title: "First editor", status: "in_progress" },
      { ...original, title: "Second editor", flow: "Second editor flow" },
    ]
    const attempts = await Promise.allSettled(edits.map(request => runOperation<Request>(requestOperations.save, { request })))
    const winners = attempts.filter(result => result.status === "fulfilled")
    const failures = attempts.filter(result => result.status === "rejected")
    expect(winners).toHaveLength(1)
    expect(failures).toHaveLength(1)
    expect(failures[0].reason).toMatchObject({ status: 409, code: "stale_request" })
    const winner = winners[0].value
    const current = await runOperation<Request>(requestOperations.getById, { id })
    expect(current).toEqual(winner)
    expect(current.updatedAt).not.toBe(original.updatedAt)
    const refreshed = await runOperation<Request>(requestOperations.save, { request: { ...current, flow: "Reconciled flow" } })
    expect(refreshed).toMatchObject({ title: current.title, status: current.status, flow: "Reconciled flow" })
    expect(refreshed.updatedAt).not.toBe(current.updatedAt)
    await expect(runOperation(requestOperations.setStatus, { id, status: "archived", expectedUpdatedAt: original.updatedAt })).rejects.toMatchObject({ status: 409, code: "stale_request" })
    expect(await runOperation<Request>(requestOperations.getById, { id })).toEqual(refreshed)
    const statusChanged = await runOperation<Request>(requestOperations.setStatus, { id, status: "archived", expectedUpdatedAt: refreshed.updatedAt })
    expect(statusChanged.status).toBe("archived")
    await expect(runOperation(requestOperations.setStatus, { id, status: "archived", expectedUpdatedAt: refreshed.updatedAt })).rejects.toMatchObject({ status: 409, code: "stale_request" })
    const afterStatus = await runOperation<Request>(requestOperations.save, { request: { ...statusChanged, title: "After status change" } })
    expect(afterStatus).toMatchObject({ status: "archived", title: "After status change" })
  })
})
