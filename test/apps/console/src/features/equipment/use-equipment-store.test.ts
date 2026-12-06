import * as React from "react"
import { beforeEach, expect, test, vi } from "vitest"
import { MocApiError } from "@moc/sdk"
import type { Equipment } from "@moc/types/equipment"
import { HookRuntime, createMockReactModule } from "../../../../broadcast/src/features/test-hook-runtime"

const update = vi.fn<(equipment: Equipment, workspaceId: string) => Promise<Equipment>>()
const getById = vi.fn<(id: string, workspaceId: string) => Promise<Equipment | null>>()
const getCurrentWorkspaceId = vi.fn(async () => "workspace")
vi.doMock("react", () => ({ ...React, ...createMockReactModule() }))
vi.doMock("../../../../../../apps/console/src/lib/moc-client", () => ({ moc: { equipment: { update, getById } } }))
vi.doMock("../../../../../../apps/console/src/data/current-workspace", () => ({ getCurrentWorkspaceId }))
const { useEquipmentStore } = await import("../../../../../../apps/console/src/features/equipment/use-equipment-store")

const initial: Equipment = {
  id: "equipment", name: "Camera", serialNumber: "CAM1", category: "camera", status: "available", bookedBy: null,
  location: "Shelf", lastActiveDate: "2026-11-18", thumbnail: null, updatedAt: "2026-11-18T12:00:00.123456Z",
}

beforeEach(() => {
  vi.resetAllMocks()
  getCurrentWorkspaceId.mockResolvedValue("workspace")
})

test("conflicts retain local location while adopting the booking status, borrower and exact version", async () => {
  const latest: Equipment = { ...initial, status: "booked_out", bookedBy: "Borrower", updatedAt: "2026-11-18T12:00:01.654321Z" }
  update.mockRejectedValueOnce(new MocApiError("Changed elsewhere", { status: 409, code: "stale_equipment" }))
  getById.mockResolvedValueOnce(latest)
  let original = initial
  const syncEquipment = vi.fn((equipment: Equipment) => { original = equipment })
  const runtime = new HookRuntime(() => useEquipmentStore(original, { syncEquipment }))
  runtime.render().actions.updateField("location", "Annex")
  await expect(runtime.rerender().actions.save()).rejects.toThrow("Latest details are loaded and your changes are kept")
  expect(runtime.rerender().state.original).toEqual(latest)
  expect(runtime.rerender().state.draft).toEqual({ ...latest, location: "Annex" })
  expect(runtime.rerender().state.isDirty).toBe(true)
  expect(syncEquipment).toHaveBeenLastCalledWith(latest)
  update.mockResolvedValueOnce({ ...latest, location: "Annex", updatedAt: "2026-11-18T12:00:02.987654Z" })
  await runtime.rerender().actions.save()
  expect(update.mock.calls[1][0]).toEqual({ ...latest, location: "Annex" })
  expect(runtime.rerender().state.isDirty).toBe(false)
  runtime.unmount()
})
