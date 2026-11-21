import { describe, expect, test } from "vitest"
import { createBookingsClient } from "../../../packages/sdk/src/bookings"
import { createEquipmentClient } from "../../../packages/sdk/src/equipment"
import { createVenueBookingsClient } from "../../../packages/sdk/src/venue-bookings"
import { createVenuesClient } from "../../../packages/sdk/src/venues"
import type { MocTransport } from "../../../packages/sdk/src/transport"
import type { Equipment } from "@moc/types/equipment"

function createTransport() {
  const calls: Array<{ capability: string; operation: string; input: unknown; workspaceId?: string }> = []
  const transport = {
    call: async <T>(capability: string, operation: string, input?: unknown, workspaceId?: string) => {
      calls.push({ capability, operation, input, workspaceId })
      return null as T
    },
  } as unknown as MocTransport
  return { calls, transport }
}

describe("equipment and venue SDK clients", () => {
  test("equipment writes project writable fields while updates retain the server version", async () => {
    const { calls, transport } = createTransport()
    const equipment: Equipment = {
      id: "camera", name: "Camera", serialNumber: "CAM1", category: "camera", status: "booked", location: "Hall",
      lastActiveDate: "2026-11-18", thumbnail: null, bookedBy: "Requester", updatedAt: "2026-11-18T10:00:00.123456Z",
    }
    await createEquipmentClient(transport).create(equipment, "workspace")
    await createEquipmentClient(transport).update(equipment, "workspace")
    const createInput = calls[0].input as { equipment: Record<string, unknown> }
    const updateInput = calls[1].input as { equipment: Record<string, unknown> }
    expect(createInput.equipment).not.toHaveProperty("bookedBy")
    expect(createInput.equipment).not.toHaveProperty("updatedAt")
    expect(updateInput.equipment).not.toHaveProperty("bookedBy")
    expect(updateInput.equipment.updatedAt).toBe(equipment.updatedAt)
  })
  test("uses explicit workspace operations for equipment and batch bookings", async () => {
    const { calls, transport } = createTransport()
    const expectedUpdatedAt = "2026-11-18T10:00:00.123456Z"
    await createEquipmentClient(transport).list("workspace")
    await createBookingsClient(transport).updateStatus("booking", "archived", expectedUpdatedAt, "workspace")

    expect(calls).toEqual([
      { capability: "equipment", operation: "list", input: undefined, workspaceId: "workspace" },
      { capability: "bookings", operation: "updateStatus", input: { id: "booking", status: "archived", expectedUpdatedAt }, workspaceId: "workspace" },
    ])
  })

  test("routes venue event and venue booking decisions through allowlisted operations", async () => {
    const { calls, transport } = createTransport()
    const expectedUpdatedAt = "2026-11-18T10:00:00.123456Z"
    const observed = { id: "venue-booking", expectedUpdatedAt }
    const venues = createVenueBookingsClient(transport)
    await createVenuesClient(transport).listEvents("workspace")
    await venues.restore(observed.id, expectedUpdatedAt, "workspace")
    await venues.cancel(observed.id, "Reason", expectedUpdatedAt, "workspace")
    await venues.approve(observed.id, expectedUpdatedAt, "workspace")
    await venues.reject(observed.id, expectedUpdatedAt, "workspace")

    expect(calls).toEqual([
      { capability: "venues", operation: "listEvents", input: undefined, workspaceId: "workspace" },
      { capability: "venueBookings", operation: "restore", input: observed, workspaceId: "workspace" },
      { capability: "venueBookings", operation: "cancel", input: { ...observed, reason: "Reason" }, workspaceId: "workspace" },
      { capability: "venueBookings", operation: "approve", input: observed, workspaceId: "workspace" },
      { capability: "venueBookings", operation: "reject", input: observed, workspaceId: "workspace" },
    ])
  })

  test("booking allocation carries its expected selection in the selected workspace", async () => {
    const { calls, transport } = createTransport()
    await createBookingsClient(transport).setEquipment("booking", ["camera"], [], "workspace")
    expect(calls).toEqual([{ capability: "bookings", operation: "setEquipment", input: { id: "booking", equipmentIds: ["camera"], expectedEquipmentIds: [] }, workspaceId: "workspace" }])
  })
})
