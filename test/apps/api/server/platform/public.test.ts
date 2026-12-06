import { describe, expect, test } from "vitest"
import type { PoolClient } from "pg"
import { operations } from "../../../../../apps/api/server/platform/public.js"
import type { PlatformContext } from "../../../../../apps/api/server/platform/context.js"

const workspaceId = "11111111-1111-4111-8111-111111111111"

function contextWithQuery(run: (sql: string, values: readonly unknown[]) => unknown[]) {
  const calls: Array<{ sql: string; values: readonly unknown[] }> = []
  const db = {
    async query(sql: string, values: readonly unknown[] = []) {
      calls.push({ sql, values })
      return { rows: run(sql, values), rowCount: 1 }
    },
  } as unknown as PoolClient
  return { context: { db, userId: "", workspaceId: "" } as PlatformContext, calls }
}

describe("public submission platform operations", () => {
  test("uses a public permission and calls only the allowlisted request catalog function", async () => {
    const { context, calls } = contextWithQuery(() => [{ key: "general", name: "General", description: null }])

    await expect(operations.listRequestCategories.permission).toBe("public")
    await expect(operations.listRequestCategories.run(context, { workspaceId })).resolves.toEqual([
      { value: "general", label: "General", description: null },
    ])
    expect(calls).toEqual([{
      sql: "SELECT key, name, description FROM public.public_list_request_categories($1::uuid)",
      values: [workspaceId],
    }])
  })

  test("keeps availability dates as venue-local calendar dates and binds venue ids", async () => {
    const { context, calls } = contextWithQuery(() => [{ venueId: "22222222-2222-4222-8222-222222222222", slotStart: "2030-10-12T16:00:00.000Z", slotEnd: "2030-10-12T16:30:00.000Z", available: true, timeZone: "Africa/Johannesburg" }])

    await expect(operations.getVenueAvailability.run(context, { workspaceId, venueId: "22222222-2222-4222-8222-222222222222", date: "2030-10-12" })).resolves.toMatchObject([
      { slotStart: "2030-10-12T16:00:00.000Z", timeZone: "Africa/Johannesburg" },
    ])
    expect(calls[0]?.values).toEqual([workspaceId, "2030-10-12", "22222222-2222-4222-8222-222222222222"])
  })

  test("passes normalized request due dates to PostgreSQL as UTC timestamps", async () => {
    const { context, calls } = contextWithQuery(() => [{ result: { id: "33333333-3333-4333-8333-333333333333", tracking_code: "REQ-ABC123" } }])

    await expect(operations.submitRequest.run(context, {
      workspaceId,
      data: { title: "Request", category: "general", dueDate: "2030-10-12T16:00:00.000Z", requestedBy: "Craig", who: "Team", what: "Record", whenText: "Sunday", whereText: "Hall", why: "Archive", how: "Camera", flow: "Setup first" },
    })).resolves.toEqual({ id: "33333333-3333-4333-8333-333333333333", trackingCode: "REQ-ABC123" })
    expect(calls[0]?.values[3]).toBe("2030-10-12T16:00:00.000Z")
    expect(calls[0]?.values).toHaveLength(12)
    expect(calls[0]?.values[11]).toBe("Setup first")
    expect(calls[0]?.sql).not.toContain("$13")
  })

  test("validates create text limits in code points before reaching PostgreSQL", async () => {
    const { context, calls } = contextWithQuery(() => [{ result: { id: "saved", tracking_code: "REQ-ABC123" } }])
    const data = { title: "😀".repeat(120), category: "general", dueDate: "2030-10-12T16:00:00.000Z", requestedBy: "😀".repeat(200), who: "😀".repeat(4000), what: "B", whenText: "C", whereText: "D", why: "E", how: "F", flow: "😀".repeat(10000) }
    await expect(operations.submitRequest.run(context, { workspaceId, data })).resolves.toMatchObject({ id: "saved" })
    await expect(operations.submitRequest.run(context, { workspaceId, data: { ...data, title: "😀".repeat(121) } })).rejects.toThrow("Invalid title")
    await expect(operations.submitRequest.run(context, { workspaceId, data: { ...data, who: "😀".repeat(4001) } })).rejects.toThrow("Invalid who")
    expect(calls).toHaveLength(1)
  })

  test.each([undefined, "22222222-2222-4222-8222-222222222222"])("rejects a missing request deadline before a database call (receipt %s)", async (submissionId) => {
    const { context, calls } = contextWithQuery(() => [])
    const data = { title: "Request", category: "general", dueDate: null, requestedBy: "A", who: "B", what: "C", whenText: "D", whereText: "E", why: "F", how: "G", flow: null }
    await expect(operations.submitRequest.run(context, { workspaceId, data, submissionId })).rejects.toThrow("Invalid due date")
    expect(calls).toHaveLength(0)
  })

  test("loads calendar metadata through the public catalog function", async () => {
    const catalog = { venues: [], timeZone: "America/New_York" }
    const { context, calls } = contextWithQuery(() => [{ result: catalog }])
    expect(operations.getVenueCatalog.permission).toBe("public")
    await expect(operations.getVenueCatalog.run(context, { workspaceId })).resolves.toEqual(catalog)
    expect(calls[0]).toEqual({ sql: "SELECT public.public_venue_catalog($1::uuid) AS result", values: [workspaceId] })
  })

  test("submits equipment intent without requiring the legacy inventory field", async () => {
    const { context, calls } = contextWithQuery(() => [{ result: { booking_id: "33333333-3333-4333-8333-333333333333", tracking_code: "BKG-ABC123", title: "Sunday setup" } }])

    await expect(operations.submitBooking.run(context, {
      workspaceId,
      data: { title: "Sunday setup", bookedBy: "Craig", checkedOutAt: "2030-10-12T16:00:00.000Z", expectedReturnAt: "2030-10-12T18:00:00.000Z", requestedEquipment: ["Camera"], otherEquipment: "Tripod" },
    })).resolves.toEqual({ bookingId: "33333333-3333-4333-8333-333333333333", trackingCode: "BKG-ABC123", title: "Sunday setup" })

    expect(calls[0]?.values).toEqual([workspaceId, "Sunday setup", [], "Craig", "2030-10-12T16:00:00.000Z", "2030-10-12T18:00:00.000Z", ["Camera"], "Tripod", null])
  })

  test("passes validated requested quantities to the booking function", async () => {
    const { context, calls } = contextWithQuery(() => [{ result: { booking_id: "33333333-3333-4333-8333-333333333333", tracking_code: "BKG-ABC123", title: "Sunday setup" } }])
    const data = { title: "Sunday setup", bookedBy: "Craig", checkedOutAt: "2030-10-12T16:00:00.000Z", expectedReturnAt: "2030-10-12T18:00:00.000Z", requestedEquipment: ["Camera ", "Mixer"], otherEquipment: null }

    await operations.submitBooking.run(context, { workspaceId, data: { ...data, requestedEquipmentQuantities: { Camera: 2 } } })
    expect(calls[0]?.values.at(-1)).toEqual({ Camera: 2 })

    for (const quantities of [{ Speaker: 1 }, { Camera: 0 }, { Camera: 100 }, { Camera: 1.5 }, { Camera: "2" }, [2]]) {
      await expect(operations.submitBooking.run(context, { workspaceId, data: { ...data, requestedEquipmentQuantities: quantities } })).rejects.toThrow("Invalid requestedEquipmentQuantities")
    }
    expect(calls).toHaveLength(1)
  })

  test("only checks for an existing receipt when a legacy inventory field is populated", async () => {
    const { context, calls } = contextWithQuery(() => [{ result: null }])
    const data = { title: "Kit", equipmentIds: ["legacy-item"], bookedBy: "A", checkedOutAt: "2030-10-12T16:00:00.000Z", expectedReturnAt: "2030-10-12T18:00:00.000Z", requestedEquipment: ["Camera"], otherEquipment: null }
    const submissionId = "22222222-2222-4222-8222-222222222222"

    await expect(operations.submitBooking.run(context, { workspaceId, data })).rejects.toThrow("Equipment is assigned by staff")
    expect(calls).toHaveLength(0)

    await expect(operations.submitBooking.run(context, { workspaceId, data, submissionId })).rejects.toThrow("Equipment is assigned by staff")
    expect(calls).toEqual([{
      sql: "SELECT public.public_replay_booking_receipt($1::uuid, $2::uuid, $3::jsonb) AS result",
      values: [workspaceId, submissionId, data],
    }])
  })

  test("routes keyed submissions through the atomic receipt function", async () => {
    const { context, calls } = contextWithQuery(() => [{ result: { id: "record", tracking_code: "REQ-ABC123", title: "Earlier request", details_changed: true } }])
    const submissionId = "22222222-2222-4222-8222-222222222222"
    const data = { title: "Changed request", category: "general", dueDate: "2030-10-12T16:00:00.000Z", requestedBy: "A", who: "B", what: "C", whenText: "D", whereText: "E", why: "F", how: "G", flow: null }
    await expect(operations.submitRequest.run(context, { workspaceId, data, submissionId })).resolves.toEqual({
      id: "record", trackingCode: "REQ-ABC123", title: "Earlier request", detailsChanged: true,
    })
    expect(calls[0]?.sql).toContain("public.public_submit_once(")
    expect(calls[0]?.values).toEqual([workspaceId, "request", submissionId, data])
    await expect(operations.submitRequest.run(context, { workspaceId, data, submissionId: "invalid" })).rejects.toThrow("Invalid submissionId")
  })

  test("scopes keyed equipment and venue bookings to their own receipt kinds", async () => {
    const submissionId = "22222222-2222-4222-8222-222222222222"
    const booking = { title: "Kit", equipmentIds: [], bookedBy: "A", checkedOutAt: "2030-10-12T16:00:00.000Z", expectedReturnAt: "2030-10-12T18:00:00.000Z", requestedEquipment: ["Camera"], otherEquipment: null }
    const venue = { venueId: submissionId, requestedBy: "A", slotStarts: ["2030-10-12T16:00:00.000Z"], eventId: null, eventOther: "Youth night", recurrence: null }
    const { context, calls } = contextWithQuery(() => [{ result: {
      id: "venue-record", booking_id: "equipment-record", tracking_code: "CODE", title: "Saved",
      starts_at: venue.slotStarts[0], ends_at: "2030-10-12T16:30:00.000Z", details_changed: true,
    } }])
    await expect(operations.submitBooking.run(context, { workspaceId, data: booking, submissionId })).resolves.toEqual({
      bookingId: "equipment-record", trackingCode: "CODE", title: "Saved", detailsChanged: true,
    })
    await expect(operations.submitVenueBooking.run(context, { workspaceId, data: venue, submissionId })).resolves.toEqual({
      id: "venue-record", trackingCode: "CODE", title: "Saved", startsAt: venue.slotStarts[0], endsAt: "2030-10-12T16:30:00.000Z", detailsChanged: true,
    })
    expect(calls.map(call => call.values)).toEqual([[workspaceId, "booking", submissionId, booking], [workspaceId, "venue", submissionId, venue]])
  })

  test("submits Other venue events with no event UUID and retains recurrence JSON", async () => {
    const { context, calls } = contextWithQuery(() => [{ result: { id: "33333333-3333-4333-8333-333333333333", tracking_code: "VEN-ABC123", title: "Youth night", starts_at: "2030-10-12T16:00:00.000Z", ends_at: "2030-10-12T17:00:00.000Z" } }])
    const recurrence = { custom: true, frequency: "week", interval: 2, weekdays: [6], end: { type: "count", count: 4 } }

    await expect(operations.submitVenueBooking.run(context, {
      workspaceId,
      data: { venueId: "22222222-2222-4222-8222-222222222222", requestedBy: "Craig", slotStarts: ["2030-10-12T16:00:00.000Z", "2030-10-12T16:30:00.000Z"], eventId: null, eventOther: "Youth night", recurrence },
    })).resolves.toEqual({ id: "33333333-3333-4333-8333-333333333333", trackingCode: "VEN-ABC123", title: "Youth night", startsAt: "2030-10-12T16:00:00.000Z", endsAt: "2030-10-12T17:00:00.000Z" })
    expect(calls[0]?.values).toEqual([workspaceId, "22222222-2222-4222-8222-222222222222", "Craig", ["2030-10-12T16:00:00.000Z", "2030-10-12T16:30:00.000Z"], null, "Youth night", recurrence])
    expect(calls[0]?.sql).not.toContain("$8")
  })

  test("sends no recurrence to PostgreSQL as SQL null", async () => {
    const { context, calls } = contextWithQuery(() => [{ result: { id: "33333333-3333-4333-8333-333333333333", tracking_code: "VEN-ABC123", title: "Youth night", starts_at: "2030-10-12T16:00:00.000Z", ends_at: "2030-10-12T16:30:00.000Z" } }])

    await operations.submitVenueBooking.run(context, {
      workspaceId,
      data: { venueId: "22222222-2222-4222-8222-222222222222", requestedBy: "Craig", slotStarts: ["2030-10-12T16:00:00.000Z"], eventId: null, eventOther: "Youth night", recurrence: null },
    })
    expect(calls[0]?.values[6]).toBeNull()
  })
})
