import { describe, expect, test } from "vitest"
import type { PlatformContext } from "../../../../../apps/api/server/platform/context"
import { operations as equipmentOperations } from "../../../../../apps/api/server/platform/equipment"
import { operations as bookingOperations } from "../../../../../apps/api/server/platform/bookings"
import { operations as venueOperations } from "../../../../../apps/api/server/platform/venue-bookings"
import type { Booking } from "@moc/types/equipment/booking"
import { findBookingItemFromScan } from "@moc/utils/equipment-scan"

type QueryCall = { text: string; values: readonly unknown[] }

function createContext(query: (text: string, values: readonly unknown[]) => Promise<{ rows: unknown[]; rowCount: number }>) {
  const calls: QueryCall[] = []
  const context = {
    workspaceId: "00000000-0000-4000-8000-000000000001",
    userId: "00000000-0000-4000-8000-000000000002",
    db: {
      query: async (text: string, values: readonly unknown[] = []) => {
        calls.push({ text, values })
        return query(text, values)
      },
    },
  } as unknown as PlatformContext
  return { context, calls }
}

describe("equipment, bookings and venue booking platform operations", () => {
  test("equipment list derives the most recent active booking and scopes SQL to its verified workspace", async () => {
    const { context, calls } = createContext(async () => ({
      rows: [{
        id: "00000000-0000-4000-8000-000000000003", name: "Camera", serial_number: "CAM-1", category: "camera", status: "booked",
        location: "Shelf A", last_active_on: null, thumbnail_url: null, booked_by: "Craig", checked_out_at: "2026-01-01T10:00:00.000Z",
      }], rowCount: 1,
    }))

    const result = await equipmentOperations.list.run(context, null) as Array<{ bookedBy: string | null; lastActiveDate: string }>
    expect(result[0]).toMatchObject({ bookedBy: "Craig", lastActiveDate: "2026-01-01T10:00:00.000Z" })
    expect(calls[0].text).toContain("WHERE e.workspace_id = $1")
    expect(calls[0].values).toEqual([context.workspaceId])
    expect(calls[0].text).toContain("b.status IN ('booked', 'checked_out')")
    expect(calls[0].text).not.toMatch(/\bnotes\b/)
    expect(result[0]).not.toHaveProperty("notes")
  })

  test.each(["create", "update"])("equipment %s persists only current properties", async (operation) => {
    const equipment = { id: "00000000-0000-4000-8000-000000000003", name: "Camera", serialNumber: "CAM-1", category: "camera", status: "available", location: "Shelf A", lastActiveDate: "2026-10-26T10:00:00.000Z", thumbnail: null, updatedAt: "2026-10-26T10:00:00.123456Z" }
    const { context, calls } = createContext(async (text) => ({ rows: text.startsWith("SELECT") && !text.includes('moc_private.entity_creation_receipts') ? [{ id: equipment.id, name: equipment.name, serial_number: equipment.serialNumber, category: equipment.category, status: equipment.status, location: equipment.location, last_active_on: "2026-10-26", thumbnail_url: null, booked_by: null }] : [], rowCount: 1 }))
    const result = await equipmentOperations[operation].run(context, { equipment })
    expect(result).not.toHaveProperty("notes")
    const mutation = calls.find(call => call.text.startsWith('INSERT INTO public.equipment') || call.text.startsWith('UPDATE public.equipment'))
    expect(mutation?.text).not.toMatch(/\bnotes\b/)
    expect(mutation?.values).toEqual(operation === "create"
      ? [equipment.id, context.workspaceId, equipment.name, equipment.serialNumber, equipment.category, equipment.status, equipment.location, "2026-10-26", null]
      : [context.workspaceId, equipment.id, equipment.name, equipment.serialNumber, equipment.category, equipment.status, equipment.location, "2026-10-26", null, equipment.updatedAt])
  })

  test("booking update persists current properties and reads back without Notes", async () => {
    const booking = { id: "00000000-0000-4000-8000-000000000003", bookedBy: "Craig", checkedOutDate: "2026-10-26T10:00:00.000Z", expectedReturnAt: "2026-10-26T12:00:00.000Z", returnedDate: null, status: "checked_out", updatedAt: "2026-10-26T10:00:00.123456Z" }
    const { context, calls } = createContext(async (text) => ({ rows: text.startsWith("SELECT") ? [{ id: booking.id, booked_by: booking.bookedBy, checked_out_at: booking.checkedOutDate, expected_return_at: booking.expectedReturnAt, returned_at: null, status: booking.status, items: [] }] : [], rowCount: 1 }))
    const result = await bookingOperations.update.run(context, { booking })
    expect(calls[0].values).toEqual([context.workspaceId, booking.id, booking.bookedBy, booking.checkedOutDate, booking.expectedReturnAt, null, booking.status, booking.updatedAt])
    expect(calls.every((call) => !/\bnotes\b/.test(call.text))).toBe(true)
    expect(result).not.toHaveProperty("notes")
  })

  test.each(['list', 'getById', 'listByEquipmentId', 'update'])("booking %s payload supports entering the equipment's printed serial number", async (operation) => {
    const row = {
      id: "00000000-0000-4000-8000-000000000003", booked_by: "Craig", checked_out_at: "2026-10-26T10:00:00.000Z",
      expected_return_at: "2026-10-26T12:00:00.000Z", returned_at: null, status: "booked", updated_at: "2026-10-26T10:00:00.123456Z",
      requested_equipment: ["Camera", "Mixer"], other_equipment: "Two microphone stands",
      items: [{ id: 'booking-item', equipment_id: 'equipment-id', name: 'Sony FX3', serial_number: 'FX3-001', category: 'camera', thumbnail_url: null }],
    }
    const { context, calls } = createContext(async text => ({ rows: text.startsWith('SELECT') ? [row] : [], rowCount: 1 }))
    const input = operation === 'update'
      ? { booking: { id: row.id, bookedBy: row.booked_by, checkedOutDate: row.checked_out_at, expectedReturnAt: row.expected_return_at, returnedDate: null, status: row.status, updatedAt: row.updated_at } }
      : operation === 'getById' ? { id: row.id } : operation === 'listByEquipmentId' ? { equipmentId: row.id } : null
    const response = await bookingOperations[operation].run(context, input) as Booking | Booking[]
    const booking = Array.isArray(response) ? response[0] : response
    const item = booking.items[0]
    expect(booking.requestedEquipment).toEqual(["Camera", "Mixer"])
    expect(booking.otherEquipment).toBe("Two microphone stands")
    expect(item.serialNumber).toBe('FX3-001')
    expect(findBookingItemFromScan(booking.items, '  FX3-001  ')).toEqual(item)
    expect(findBookingItemFromScan(booking.items, 'FX3-002')).toBeNull()
    const read = calls.find(call => call.text.startsWith('SELECT'))
    expect(read?.text).toContain("'serial_number', e.serial_number")
    expect(read?.text).toContain('e.workspace_id=b.workspace_id')
  })

  test('bookings without a serial number still support equipment ID scanning', async () => {
    const { context } = createContext(async () => ({
      rows: [{ id: 'booking', checked_out_at: '2026-10-26T10:00:00.000Z', expected_return_at: '2026-10-26T12:00:00.000Z', items: [{ id: 'item', equipment_id: 'equipment-id', name: 'Camera', serial_number: null, category: 'camera', thumbnail_url: null }] }], rowCount: 1,
    }))
    const [booking] = await bookingOperations.list.run(context, null) as Booking[]
    expect(booking.items[0]).not.toHaveProperty('serialNumber')
    expect(booking.requestedEquipment).toEqual([])
    expect(booking.otherEquipment).toBeNull()
    expect(findBookingItemFromScan(booking.items, 'equipment-id')).toEqual(booking.items[0])
  })

  test("booking allocation delegates validated IDs and expected allocation to the workspace transaction", async () => {
    const id = "00000000-0000-4000-8000-000000000003"
    const equipmentId = "00000000-0000-4000-8000-000000000004"
    const { context, calls } = createContext(async text => ({
      rows: text.includes("FROM public.bookings") ? [{ id, checked_out_at: "2026-10-26T10:00:00.000Z", expected_return_at: "2026-10-26T12:00:00.000Z", items: [] }] : [], rowCount: 1,
    }))
    expect(bookingOperations.setEquipment.permission).toBe("can_update")
    await bookingOperations.setEquipment.run(context, { id, equipmentIds: [equipmentId], expectedEquipmentIds: [] })
    expect(calls[0].values).toEqual([context.workspaceId, id, [equipmentId], []])
    expect(calls[0].text).toContain("public.set_booking_equipment")
    await expect(bookingOperations.setEquipment.run(context, { id, equipmentIds: [equipmentId, equipmentId], expectedEquipmentIds: [] })).rejects.toThrow("Choose valid equipment")
  })

  test.each([
    { operation: equipmentOperations.create, input: { equipment: { notes: "Obsolete" } } },
    { operation: equipmentOperations.update, input: { equipment: { notes: "Obsolete" } } },
    { operation: bookingOperations.update, input: { booking: { notes: "Obsolete" } } },
  ])("rejects obsolete Notes input before querying", async ({ operation, input }) => {
    const { context, calls } = createContext(async () => ({ rows: [], rowCount: 0 }))
    await expect(operation.run(context, input)).rejects.toThrow("Unexpected input field")
    expect(calls).toHaveLength(0)
  })

  test("archiving a booking leaves its checkout and return timestamps intact", async () => {
    const id = "00000000-0000-4000-8000-000000000003"
    const expectedUpdatedAt = "2026-11-18T00:00:00.123456Z"
    const { context, calls } = createContext(async text => ({
      rows: text.includes("FOR UPDATE") ? [{ status: "returned", matches_version: true }] : text.startsWith("SELECT") ? [{ id, items: [] }] : [],
      rowCount: 1,
    }))
    await bookingOperations.updateStatus.run(context, { id, status: "archived", expectedUpdatedAt })

    expect(calls[0].values).toEqual([context.workspaceId, id, expectedUpdatedAt])
    expect(calls[1].text).toContain("returned_at=CASE WHEN $3::public.booking_status='returned' THEN clock_timestamp() ELSE returned_at END")
    expect(calls[1].text).not.toContain("checked_out_at")
    expect(calls[1].values).toEqual([context.workspaceId, id, "archived"])
  })

  test.each(["checked_out", "returned"])("retrying the already-applied %s status skips writes and preserves timestamps", async (status) => {
    const id = "00000000-0000-4000-8000-000000000003"
    const { context, calls } = createContext(async (text) => ({
      rows: text.includes("FOR UPDATE") ? [{ status, matches_version: true }] : [{ id }],
      rowCount: 1,
    }))
    await expect(bookingOperations.updateStatus.run(context, { id, status, expectedUpdatedAt: "2026-11-18T00:00:00.123456Z" })).resolves.toMatchObject({ id })

    expect(calls[0].text).toContain("updated_at=$3::timestamptz")
    expect(calls).toHaveLength(2)
    expect(calls[1].text).toContain("FROM public.bookings b WHERE b.workspace_id=$1 AND b.id=$2")
    expect(calls[1].values).toEqual([context.workspaceId, id])
  })

  test("a skipped status update still reports missing or cross-workspace bookings", async () => {
    const { context } = createContext(async () => ({ rows: [], rowCount: 0 }))
    await expect(bookingOperations.updateStatus.run(context, { id: "00000000-0000-4000-8000-000000000003", status: "returned", expectedUpdatedAt: "2026-11-18T00:00:00.123456Z" })).rejects.toMatchObject({ status: 404, code: "not_found" })
  })

  test("cancellation records the verified actor and retains recurrence occurrence grouping", async () => {
    const calls: QueryCall[] = []
    const bookingRow = {
      id: "00000000-0000-4000-8000-000000000003", workspace_id: "00000000-0000-4000-8000-000000000001", venue_id: "00000000-0000-4000-8000-000000000004",
      event_id: null, event_other: "Workshop", tracking_code: "VEN-ABC123", title: "Workshop", requested_by: "Craig", status: "cancelled",
      starts_at: "2026-09-01T10:00:00.000Z", ends_at: "2026-09-08T11:00:00.000Z",
      recurrence: { custom: false, frequency: "week", interval: 1, weekdays: [2], end: { type: "count", count: 2 } },
      cancelled_at: "2026-08-01T10:00:00.000Z", cancelled_by: "00000000-0000-4000-8000-000000000002", cancel_reason: "Change of plans",
      approved_at: null, approved_by: null, rejected_at: null, rejected_by: null, created_at: "2026-08-01T09:00:00.000Z", updated_at: "2026-08-01T10:00:00.000Z",
      venue_name: "Hall", venue_description: "Main auditorium", event_name: null, canceller_name: "Craig Person", approver_name: null, rejecter_name: null,
      slots: [
        { occurrence_index: 1, slot_start: "2026-09-08T10:30:00.000Z", slot_end: "2026-09-08T11:00:00.000Z" },
        { occurrence_index: 1, slot_start: "2026-09-08T10:00:00.000Z", slot_end: "2026-09-08T10:30:00.000Z" },
        { occurrence_index: 0, slot_start: "2026-09-01T10:00:00.000Z", slot_end: "2026-09-01T10:30:00.000Z" },
      ],
    }
    const context = {
      workspaceId: "00000000-0000-4000-8000-000000000001",
      userId: "00000000-0000-4000-8000-000000000002",
      db: { query: async (text: string, values: readonly unknown[] = []) => {
        calls.push({ text, values })
        return calls.length === 1 ? { rows: [], rowCount: 1 } : { rows: [bookingRow], rowCount: 1 }
      } },
    } as unknown as PlatformContext

    const result = await venueOperations.cancel.run(context, { id: bookingRow.id, reason: " Change of plans ", expectedUpdatedAt: "2026-08-01T09:00:00.123456Z" }) as { occurrences: unknown[]; cancelledBy: string }
    expect(calls[0].values[0]).toBe(context.workspaceId)
    expect(calls[0].values[4]).toBe(context.userId)
    expect(calls[0].values[5]).toBe("Change of plans")
    expect(calls[0].values[11]).toBe("2026-08-01T09:00:00.123456Z")
    expect(result.cancelledBy).toBe("Craig Person")
    expect(result.occurrences).toEqual([
      { index: 0, startsAt: "2026-09-01T10:00:00.000Z", endsAt: "2026-09-01T10:30:00.000Z" },
      { index: 1, startsAt: "2026-09-08T10:00:00.000Z", endsAt: "2026-09-08T11:00:00.000Z" },
    ])
    expect(calls.every((call) => !/\bnotes\b/.test(call.text))).toBe(true)
    expect(result).not.toHaveProperty("notes")
  })

  test("restoring a booking turns a slot unique violation into the established conflict", async () => {
    const { context } = createContext(async () => { throw Object.assign(new Error("unique"), { code: "23505" }) })
    await expect(venueOperations.restore.run(context, { id: "00000000-0000-4000-8000-000000000003", expectedUpdatedAt: "2026-08-01T09:00:00.123456Z" })).rejects.toMatchObject({
      status: 409,
      code: "conflict",
      message: "Those times have since been booked by someone else.",
    })
  })
})
