import { expect, test, vi } from "vitest"
import { createBookingsClient } from "../../../packages/sdk/src/bookings"
import { createVenueBookingsClient } from "../../../packages/sdk/src/venue-bookings"
import { createStreamsClient } from "../../../packages/sdk/src/streams"
import { createChecklistsClient } from "../../../packages/sdk/src/checklists"
import type { MocTransport } from "../../../packages/sdk/src/transport"

test("request association clients preserve explicit workspace and null detach", async () => {
  const call = vi.fn().mockResolvedValue(null)
  const transport = { call } as unknown as MocTransport
  await createBookingsClient(transport).setRequest("equipment-booking", "request", null, "workspace")
  await createVenueBookingsClient(transport).setRequest("venue-booking", null, "previous", "workspace")
  await createStreamsClient(transport).setStreamRequest("stream", "request", "previous", "workspace")
  await createStreamsClient(transport).setMeetingRequest("meeting", null, "previous", "workspace")
  await createChecklistsClient(transport).setRequest("checklist", "request", null, "workspace")
  expect(call.mock.calls).toEqual([
    ["bookings", "setRequest", { id: "equipment-booking", requestId: "request", expectedRequestId: null }, "workspace"],
    ["venueBookings", "setRequest", { id: "venue-booking", requestId: null, expectedRequestId: "previous" }, "workspace"],
    ["streams", "setStreamRequest", { id: "stream", requestId: "request", expectedRequestId: "previous" }, "workspace"],
    ["streams", "setMeetingRequest", { id: "meeting", requestId: null, expectedRequestId: "previous" }, "workspace"],
    ["checklists", "setRequest", { id: "checklist", requestId: "request", expectedRequestId: null }, "workspace"],
  ])
})
