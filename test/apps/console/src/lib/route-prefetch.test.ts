import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

const loaders = vi.hoisted(() => ({ calls: [] as string[] }))
vi.mock("../../../../../apps/console/src/lib/route-modules", () => ({
  routeModules: new Proxy({}, { get: (_target, name: string) => async () => { loaders.calls.push(name) } }),
}))

import { prefetchRoutesWhenIdle } from "../../../../../apps/console/src/lib/route-prefetch"

describe("idle route prefetch", () => {
  beforeEach(() => {
    vi.useFakeTimers()
    loaders.calls.length = 0
    vi.stubGlobal("window", { setTimeout, clearTimeout })
  })
  afterEach(() => {
    vi.useRealTimers()
    vi.unstubAllGlobals()
  })

  it.each([{ saveData: true }, { effectiveType: "3g" }, { effectiveType: "slow-2g" }])("spends no data ahead of time on %o", (connection) => {
    vi.stubGlobal("navigator", { connection })
    prefetchRoutesWhenIdle()
    vi.advanceTimersByTime(60_000)
    expect(loaders.calls).toEqual([])
  })

  it("leaves the network to the first screen, and can be cancelled", () => {
    vi.stubGlobal("navigator", {})
    const cancel = prefetchRoutesWhenIdle()
    vi.advanceTimersByTime(3000)
    expect(loaders.calls).toEqual([])
    cancel()
    vi.advanceTimersByTime(60_000)
    expect(loaders.calls).toEqual([])
    prefetchRoutesWhenIdle()
    vi.advanceTimersByTime(4000)
    expect(loaders.calls).toContain("overviewPage")
  })
})
