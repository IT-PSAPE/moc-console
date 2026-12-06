import * as React from "react"
import { expect, test, vi } from "vitest"
import type { MiniAppRequest, MiniAppResponse, MiniAppScanMode, MiniAppTarget } from "@moc/notifications"
import { HookRuntime, createMockReactModule } from "../../../../broadcast/src/features/test-hook-runtime"
import { deferred, settle } from "../../../../../helpers/async"

const post = vi.fn<(request: MiniAppRequest) => Promise<MiniAppResponse>>()
vi.doMock("react", () => ({ ...React, ...createMockReactModule() }))
vi.doMock("../../../../../../apps/request/src/data/telegram-mini-app", () => ({ postTelegramMiniApp: post }))
const { useEquipmentScan } = await import("../../../../../../apps/request/src/features/telegram/use-equipment-scan")
const { useMiniAppDetail } = await import("../../../../../../apps/request/src/features/telegram/use-mini-app-detail")

test("a lost scan response keeps the submission ID and the return flow gets its own", async () => {
  const original = deferred<MiniAppResponse>()
  post.mockReturnValueOnce(original.promise)
  const target: MiniAppTarget = { id: "booking", kind: "booking" }
  const runtime = new HookRuntime((scanMode: MiniAppScanMode) => {
    const detail = useMiniAppDetail({ initData: "signed", target })
    const scan = useEquipmentScan({
      bookingId: target.id, items: [], scanMode, webApp: null, onSubmit: detail.actions.completeBookingScan,
    })
    return { detail, scan }
  })

  const initial = runtime.render("check_out")
  initial.scan.actions.finish()
  initial.scan.actions.finish()
  await initial.detail.actions.runAction("booking", target.id, "check_out")
  expect(post).toHaveBeenCalledTimes(1)
  expect(runtime.rerender().detail.state.pendingMutation).toBe("booking.scan_complete")
  const firstRequest = post.mock.calls[0][0]
  expect(firstRequest).toMatchObject({ op: "booking.scan_complete", mode: "check_out", idempotencyKey: expect.any(String) })

  original.resolve({ ok: false, error: "invalid", message: "The response was lost." })
  await settle()
  const failed = runtime.rerender()
  expect(failed.scan.state.submitError).toBe("The response was lost.")
  expect(failed.detail.state.pendingMutation).toBeNull()

  const success: MiniAppResponse = {
    ok: true,
    viewer: { userId: "member", name: "Test Member", canUpdate: true },
    detail: {
      kind: "booking", id: "booking", title: "Equipment", trackingCode: null,
      status: { value: "checked_out", label: "Checked out", color: "blue" },
      fields: [], actions: [], equipment: [], scanMode: "return",
    },
  }
  post.mockResolvedValue(success)
  await failed.scan.actions.retrySubmission()
  expect(post.mock.calls[1][0]).toEqual(firstRequest)
  const settled = runtime.rerender()
  expect(settled.detail.state.detail).toEqual(success.detail)
  expect(settled.scan.state.submitError).toBeNull()

  runtime.render("return").scan.actions.finish()
  await settle()
  const returnRequest = post.mock.calls[2][0]
  expect(returnRequest).toMatchObject({ op: "booking.scan_complete", mode: "return", idempotencyKey: expect.any(String) })
  if (firstRequest.op !== "booking.scan_complete" || returnRequest.op !== "booking.scan_complete") throw new Error("Expected scan requests")
  expect(returnRequest.idempotencyKey).not.toBe(firstRequest.idempotencyKey)
  runtime.unmount()
})
