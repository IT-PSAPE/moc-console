import { afterEach, expect, test, vi } from "vitest"
import { cropCoverBlob } from "../../../../../apps/broadcast/src/data/crop-cover-blob"

afterEach(() => vi.unstubAllGlobals())

test("rejects undecodable artwork instead of returning a broken image blob", async () => {
  vi.stubGlobal("createImageBitmap", vi.fn().mockRejectedValue(new Error("Invalid image")))

  await expect(cropCoverBlob(new Blob([new Uint8Array([1, 2, 3])], { type: "image/png" }))).resolves.toBeNull()
})

test("keeps valid artwork when canvas cropping is unavailable and releases the decoded bitmap", async () => {
  const close = vi.fn()
  vi.stubGlobal("createImageBitmap", vi.fn().mockResolvedValue({ width: 32, height: 32, close }))
  vi.stubGlobal("OffscreenCanvas", undefined)
  const blob = new Blob([new Uint8Array([1, 2, 3])], { type: "image/png" })

  await expect(cropCoverBlob(blob)).resolves.toBe(blob)
  expect(close).toHaveBeenCalledOnce()
})
