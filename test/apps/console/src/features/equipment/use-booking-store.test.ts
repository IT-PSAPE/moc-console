import * as React from "react"
import { beforeEach, expect, test, vi } from "vitest"
import { MocApiError } from "@moc/sdk"
import type { Booking } from "@moc/types/equipment"
import { HookRuntime, createMockReactModule } from "../../../../broadcast/src/features/test-hook-runtime"
import { deferred, settle } from "../../../../../helpers/async"

const update = vi.fn<(booking: Booking, workspaceId: string) => Promise<Booking>>()
const getById = vi.fn<(id: string, workspaceId: string) => Promise<Booking | null>>()
const getCurrentWorkspaceId = vi.fn(async () => "workspace-a")
vi.doMock("react", () => ({ ...React, ...createMockReactModule() }))
vi.doMock("../../../../../../apps/console/src/lib/moc-client", () => ({ moc: { bookings: { update, getById } } }))
vi.doMock("../../../../../../apps/console/src/data/current-workspace", () => ({ getCurrentWorkspaceId }))
const { useBookingStore } = await import("../../../../../../apps/console/src/features/equipment/use-booking-store")

const original: Booking = {
  id: "booking", trackingCode: "BKG-TEST", title: "Camera booking", status: "booked", bookedBy: "Requester",
  checkedOutDate: "2026-11-18T10:00:00.000000Z", expectedReturnAt: "2027-01-01T10:00:00.000000Z", returnedDate: null,
  duration: "1 day", items: [], createdAt: "2026-01-01T00:00:00.000Z", updatedAt: "2026-11-18T00:00:00.123456Z",
}
const latest: Booking = {
  ...original, status: "checked_out", checkedOutDate: "2026-11-18T10:01:00.987654Z", updatedAt: "2026-11-18T10:01:01.654321Z",
}

function createStore() {
  let initial = original
  const syncBooking = vi.fn((booking: Booking) => { initial = booking })
  const runtime = new HookRuntime(() => useBookingStore(initial, { syncBooking }))
  runtime.render()
  return { runtime, syncBooking }
}

beforeEach(() => {
  vi.resetAllMocks()
  getCurrentWorkspaceId.mockResolvedValue("workspace-a")
})

test("a stale booking name edit retains its draft and adopts the later checkout before an explicit retry", async () => {
  update.mockRejectedValueOnce(new MocApiError("Changed elsewhere", { status: 409, code: "stale_booking" }))
  const readback = deferred<Booking | null>()
  getById.mockReturnValueOnce(readback.promise)
  const { runtime } = createStore()
  runtime.rerender().actions.updateField("bookedBy", "Local requester")
  const saving = runtime.rerender().actions.save()
  await settle()
  runtime.rerender().actions.updateField("bookedBy", "Newer local requester")
  runtime.rerender()
  getCurrentWorkspaceId.mockResolvedValue("workspace-b")
  readback.resolve(latest)
  await expect(saving).rejects.toThrow("Latest details are loaded and your changes are kept")
  expect(getById).toHaveBeenCalledWith("booking", "workspace-a")
  expect(runtime.rerender().state.draft).toEqual({ ...latest, bookedBy: "Newer local requester" })
  getCurrentWorkspaceId.mockResolvedValue("workspace-a")
  const saved = { ...latest, bookedBy: "Newer local requester", updatedAt: "2026-11-18T10:01:02.345678Z" }
  update.mockResolvedValueOnce(saved)
  await runtime.rerender().actions.save()
  expect(update.mock.calls[1][0]).toEqual({ ...latest, bookedBy: "Newer local requester" })
  expect(runtime.rerender().state.draft).toEqual(saved)
  expect(runtime.rerender().state.isDirty).toBe(false)
})

test("an unavailable conflict readback keeps the draft and original server version", async () => {
  update.mockRejectedValueOnce(new MocApiError("Changed elsewhere", { status: 409, code: "stale_booking" }))
  getById.mockRejectedValueOnce(new Error("Read unavailable"))
  const { runtime } = createStore()
  runtime.rerender().actions.updateField("bookedBy", "Keep this requester")
  await expect(runtime.rerender().actions.save()).rejects.toThrow("Read unavailable")
  expect(runtime.rerender().state.draft).toEqual({ ...original, bookedBy: "Keep this requester" })
  expect(runtime.rerender().state.original).toEqual(original)
})

test("a retry after a committed response loss accepts canonical timestamp readback", async () => {
  update.mockRejectedValueOnce(new MocApiError("Changed elsewhere", { status: 409, code: "stale_booking" }))
  const saved = { ...original, bookedBy: "Committed requester", updatedAt: "2026-11-18T10:01:02.345678Z" }
  getById.mockResolvedValueOnce(saved)
  const { runtime } = createStore()
  runtime.rerender().actions.updateField("bookedBy", "Committed requester")
  runtime.rerender().actions.updateField("expectedReturnAt", "2027-01-01T10:00:00.000Z")
  await expect(runtime.rerender().actions.save()).resolves.toEqual(saved)
  expect(runtime.rerender().state.draft).toEqual(saved)
})
