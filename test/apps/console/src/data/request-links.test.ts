import { queryClient } from "../../../../../apps/console/src/lib/query-client"
import { MocApiError } from "@moc/sdk/error"
import { beforeEach, expect, test, vi } from "vitest"
import { setRecordRequest } from "../../../../../apps/console/src/data/request-links"
import { getWorkspaceResourceState, setWorkspaceResourceData } from "../../../../../apps/console/src/data/workspace-resource-cache"

const { setRequest, getById } = vi.hoisted(() => ({ setRequest: vi.fn().mockResolvedValue(undefined), getById: vi.fn().mockRejectedValue(new Error('Read unavailable')) }))
vi.mock("../../../../../apps/console/src/lib/moc-client", () => ({ moc: { checklists: { setRequest, getById }, bookings: { setRequest, getById } } }))

beforeEach(() => { vi.clearAllMocks() })

test("relationship updates preserve the rest of the cached collection and record fields", async () => {
  const initial = [
    { id: "first", name: "Completed run", requestId: "old", items: [{ checked: true }] },
    { id: "second", name: "Other run", requestId: "other", items: [] },
  ]
  setWorkspaceResourceData("workspace", "checklists", initial)
  setWorkspaceResourceData("workspace", "request-linked-records", [{ id: "first" }])
  getById.mockResolvedValueOnce({ ...initial[0], requestId: undefined })
  await setRecordRequest("checklist", "first", null, "old", "workspace")
  expect(setRequest).toHaveBeenCalledWith("first", null, "old", "workspace")
  expect(getWorkspaceResourceState("workspace", "checklists").data).toEqual([
    { ...initial[0], requestId: undefined }, initial[1],
  ])
  expect(queryClient.getQueryState(["workspace", "workspace", "request-linked-records"])?.isInvalidated).toBe(true)
})

test("a failed association keeps cached records intact", async () => {
  const initial = [{ id: "booking", title: "Camera", requestId: "old", status: "returned" }]
  setWorkspaceResourceData("workspace", "bookings", initial)
  setRequest.mockRejectedValueOnce(new Error("Denied"))
  await expect(setRecordRequest("booking", "booking", "next", "old", "workspace")).rejects.toThrow("Denied")
  expect(getWorkspaceResourceState("workspace", "bookings").data).toEqual(initial)
})

test('link changes refresh both requests and the item even when its collection was never loaded', async () => {
  const workspaceId = 'unloaded-link-workspace'
  setWorkspaceResourceData(workspaceId, 'booking:booking:request-link', { requestId: 'previous', options: [] })
  const keys = ['item-activity:booking:booking', 'item-activity:request:previous', 'item-activity:request:next']
  for (const resource of keys) queryClient.setQueryData(['workspace', workspaceId, resource], [])
  await setRecordRequest('booking', 'booking', 'next', 'previous', workspaceId)
  for (const resource of keys) expect(queryClient.getQueryState(['workspace', workspaceId, resource])?.isInvalidated).toBe(true)
  expect(getWorkspaceResourceState(workspaceId, 'bookings').data).toBeUndefined()
})

test("a conflict reconciles the observed record and invalidates both linked views", async () => {
  const workspaceId = "stale-link-workspace"
  const old = { id: "booking", title: "Camera", requestId: "old", status: "returned" }
  const latest = { ...old, requestId: "new" }
  setWorkspaceResourceData(workspaceId, "bookings", [old])
  setWorkspaceResourceData(workspaceId, "request-linked-records", [])
  setWorkspaceResourceData(workspaceId, "booking:booking:request-link", { requestId: old.requestId, options: [] })
  setRequest.mockRejectedValueOnce(new MocApiError("Stale", { status: 409, code: "stale_request_link" }))
  getById.mockResolvedValueOnce(latest)
  await expect(setRecordRequest("booking", "booking", null, old.requestId, workspaceId)).rejects.toMatchObject({ code: "stale_request_link" })
  expect(getWorkspaceResourceState(workspaceId, "bookings").data).toEqual([latest])
  expect(queryClient.getQueryState(["workspace", workspaceId, "request-linked-records"])?.isInvalidated).toBe(true)
  expect(queryClient.getQueryState(["workspace", workspaceId, "booking:booking:request-link"])?.isInvalidated).toBe(true)
})
