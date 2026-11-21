import { describe, expect, test } from "vitest"
import { createMocTransport } from "../../../packages/sdk/src/transport"
import { createPublicSubmissionsClient } from "../../../packages/sdk/src/public-submissions"

describe("public submissions SDK", () => {
  test("calls the public catalog and availability allowlist with workspace ids", async () => {
    const calls: Array<{ capability: string; operation: string; input: unknown; workspaceId?: string }> = []
    const client = createPublicSubmissionsClient({
      ...createMocTransport("/"),
      async call<T>(capability: string, operation: string, input?: unknown, workspaceId?: string): Promise<T> {
        calls.push({ capability, operation, input, workspaceId })
        return [] as T
      },
    })

    await client.listRequestCategories("workspace-1")
    await client.listVenues("workspace-1")
    await client.getVenueCatalog("workspace-1")
    await client.getVenueCatalog("workspace-1")
    await client.listVenueEvents("workspace-1")
    await client.getVenueAvailability("workspace-1", "venue-1", "2030-10-12")

    expect(calls).toEqual([
      { capability: "publicSubmissions", operation: "listRequestCategories", input: { workspaceId: "workspace-1" }, workspaceId: "workspace-1" },
      { capability: "publicSubmissions", operation: "listVenues", input: { workspaceId: "workspace-1" }, workspaceId: "workspace-1" },
      { capability: "publicSubmissions", operation: "getVenueCatalog", input: { workspaceId: "workspace-1" }, workspaceId: "workspace-1" },
      { capability: "publicSubmissions", operation: "getVenueCatalog", input: { workspaceId: "workspace-1" }, workspaceId: "workspace-1" },
      { capability: "publicSubmissions", operation: "listVenueEvents", input: { workspaceId: "workspace-1" }, workspaceId: "workspace-1" },
      { capability: "publicSubmissions", operation: "getVenueAvailability", input: { workspaceId: "workspace-1", venueId: "venue-1", date: "2030-10-12" }, workspaceId: "workspace-1" },
    ])
  })

  test("submits each public form through its named API operation", async () => {
    const calls: Array<{ operation: string; input: unknown; workspaceId?: string }> = []
    const client = createPublicSubmissionsClient({
      ...createMocTransport("/"),
      async call<T>(_capability: string, operation: string, input?: unknown, workspaceId?: string): Promise<T> {
        calls.push({ operation, input, workspaceId })
        return { id: "submission-1", trackingCode: "REQ-ABC123" } as T
      },
    })
    const request = { title: "Request", category: "general", dueDate: "2030-10-12T16:00:00.000Z", requestedBy: "A", who: "B", what: "C", whenText: "D", whereText: "E", why: "F", how: "G", flow: null }
    const booking = { title: "Booking", equipmentIds: ["item-1"], bookedBy: "A", checkedOutAt: "2030-10-12T10:00:00.000Z", expectedReturnAt: "2030-10-12T12:00:00.000Z", requestedEquipment: [], otherEquipment: null }
    const venue = { venueId: "venue-1", requestedBy: "A", slotStarts: ["2030-10-12T10:00:00.000Z"], eventId: null, eventOther: "Youth night", recurrence: { custom: true, frequency: "week", interval: 1, weekdays: [6], end: { type: "count", count: 3 } } }

    await client.submitRequest("workspace-1", request)
    await client.submitBooking("workspace-1", booking)
    await client.submitVenueBooking("workspace-1", venue)

    expect(calls).toEqual([
      { operation: "submitRequest", input: { workspaceId: "workspace-1", data: request }, workspaceId: "workspace-1" },
      { operation: "submitBooking", input: { workspaceId: "workspace-1", data: booking }, workspaceId: "workspace-1" },
      { operation: "submitVenueBooking", input: { workspaceId: "workspace-1", data: venue }, workspaceId: "workspace-1" },
    ])
  })

  test("keeps tracking on the existing HTTP contract and returns submission data", async () => {
    const seen: Array<{ url: string; method: string; body: unknown }> = []
    const transport = createMocTransport("https://api.example.test", { fetchImpl: async (url, init) => {
      seen.push({ url: String(url), method: init?.method ?? "GET", body: init?.body ? JSON.parse(String(init.body)) : null })
      return Response.json({ submission: { trackingCode: "REQ-ABC123", type: "request" } })
    } })
    const client = createPublicSubmissionsClient(transport)

    await client.lookupTracking("REQ-ABC123")

    expect(seen).toEqual([{ url: "https://api.example.test/api/public/submissions", method: "POST", body: { trackingCode: "REQ-ABC123" } }])
  })

  test("carries the caller's stable request submission ID across retries", async () => {
    const inputs: unknown[] = []
    const client = createPublicSubmissionsClient({
      ...createMocTransport("/"),
      async call<T>(_capability: string, _operation: string, input?: unknown): Promise<T> {
        inputs.push(input)
        return { id: "record", trackingCode: "REQ-ABC123", title: "Request" } as T
      },
    })
    const data = { title: "Request", category: "general", dueDate: "2030-10-12T16:00:00.000Z", requestedBy: "A", who: "B", what: "C", whenText: "D", whereText: "E", why: "F", how: "G", flow: null }
    await client.submitRequest("workspace", data, "11111111-1111-4111-8111-111111111111")
    await client.submitRequest("workspace", data, "11111111-1111-4111-8111-111111111111")
    expect(inputs).toEqual(Array(2).fill({ data, workspaceId: "workspace", submissionId: "11111111-1111-4111-8111-111111111111" }))
  })

  test("carries stable identities for equipment and venue booking retries", async () => {
    const calls: Array<{ operation: string; input: unknown }> = []
    const client = createPublicSubmissionsClient({
      ...createMocTransport("/"),
      async call<T>(_capability: string, operation: string, input?: unknown): Promise<T> {
        calls.push({ operation, input })
        return { id: "record", bookingId: "record", trackingCode: "CODE", title: "Saved" } as T
      },
    })
    const submissionId = "11111111-1111-4111-8111-111111111111"
    const booking = { title: "Booking", equipmentIds: [], bookedBy: "A", checkedOutAt: "2030-10-12T10:00:00.000Z", expectedReturnAt: "2030-10-12T12:00:00.000Z", requestedEquipment: ["Camera"], otherEquipment: null }
    const venue = { venueId: "venue", requestedBy: "A", slotStarts: ["2030-10-12T10:00:00.000Z"], eventId: null, eventOther: "Event", recurrence: null }
    await client.submitBooking("workspace", booking, submissionId)
    await client.submitVenueBooking("workspace", venue, submissionId)
    expect(calls).toEqual([
      { operation: "submitBooking", input: { workspaceId: "workspace", data: booking, submissionId } },
      { operation: "submitVenueBooking", input: { workspaceId: "workspace", data: venue, submissionId } },
    ])
  })

  test("keeps the notification wake alive independently of the submission response", async () => {
    const fetchCalled = Promise.withResolvers<{ path: string; options: RequestInit | undefined }>()
    const transport = createMocTransport("https://api.example.test", { fetchImpl: async (path, options) => {
      fetchCalled.resolve({ path: String(path), options })
      return Response.json({ error: "Unavailable" }, { status: 503 })
    } })
    const client = createPublicSubmissionsClient(transport)

    client.notifyCreated("booking", "booking-1", "BKG-ABCDEF123456")

    const { path, options } = await fetchCalled.promise
    expect(path).toBe("https://api.example.test/api/notify/booking")
    expect(options).toMatchObject({ method: "POST", keepalive: true })
    expect(JSON.parse(String(options?.body))).toEqual({ booking_id: "booking-1", tracking_code: "BKG-ABCDEF123456" })
  })

  test.each([
    ["POST", "The submission could not be loaded."],
    ["PATCH", "The submission could not be updated."],
    ["DELETE", "The submission could not be deleted."],
  ])("uses the %s operation in a non-JSON failure", async (method, message) => {
    const client = createPublicSubmissionsClient(createMocTransport("/", { fetchImpl: async () => new Response("Gateway unavailable", { status: 503 }) }))
    const result = method === "POST" ? client.lookupTracking("REQ-ABC123") : method === "PATCH" ? client.updateTracking({}) : client.deleteTracking({})
    await expect(result).rejects.toMatchObject({ message, status: 503 })
  })

  test("keeps not-found lookups nullable and distinguishes tracking conflicts", async () => {
    let status = 404
    let conflictCode = "stale"
    const transport = createMocTransport("/", { fetchImpl: async () => Response.json(
      status === 404 ? { error: "Submission not found" } : { error: "Tracking mutation conflict", code: conflictCode },
      { status },
    ) })
    const client = createPublicSubmissionsClient(transport)

    await expect(client.lookupTracking("REQ-ABC123")).resolves.toBeNull()
    status = 409
    for (conflictCode of ["stale", "locked", "venue_slot_conflict"]) {
      await expect(client.updateTracking({ trackingCode: "REQ-ABC123", updatedAt: "2030-01-01T00:00:00.000Z" }))
        .rejects.toMatchObject({ name: "PublicSubmissionApiError", status: 409, code: conflictCode, message: "Tracking mutation conflict" })
    }
  })
})
