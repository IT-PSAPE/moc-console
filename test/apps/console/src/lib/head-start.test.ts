import { describe, expect, it, vi } from "vitest"
import { createHeadStart } from "../../../../../apps/console/src/lib/head-start"

describe("head start", () => {
  it("hands over the started request once", async () => {
    const load = vi.fn(async () => "answer")
    const headStart = createHeadStart(load)
    expect(headStart.take()).toBeNull()
    headStart.start()
    await expect(headStart.take()).resolves.toBe("answer")
    expect(headStart.take()).toBeNull()
    expect(load).toHaveBeenCalledOnce()
  })

  it("forgets a request that failed before anyone asked for it", async () => {
    const headStart = createHeadStart(async () => { throw new Error("signed out") })
    headStart.start()
    await Promise.resolve()
    await Promise.resolve()
    expect(headStart.take()).toBeNull()
  })
})
