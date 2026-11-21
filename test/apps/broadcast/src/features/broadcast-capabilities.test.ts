import { describe, expect, test } from "vitest"
import { canUseFullscreen, getInitialOnlineState, probeMediaVolume } from "../../../../../apps/broadcast/src/features/broadcast-capabilities"

describe("canUseFullscreen", () => {
  test("requires both an enabled document and the element API", () => {
    expect(canUseFullscreen({ fullscreenEnabled: true, documentElement: { requestFullscreen() {} } })).toBe(true)
    expect(canUseFullscreen({ fullscreenEnabled: false, documentElement: { requestFullscreen() {} } })).toBe(false)
    expect(canUseFullscreen({ fullscreenEnabled: true, documentElement: {} })).toBe(false)
    expect(canUseFullscreen({ fullscreenEnabled: undefined as unknown as boolean })).toBe(false)
  })
})

describe("probeMediaVolume", () => {
  test("detects a volume that sticks and restores it", () => {
    const media = { volume: 1 }
    expect(probeMediaVolume(media)).toBe(true)
    expect(media.volume).toBe(1)
  })

  test("detects iOS-style volume that ignores writes", () => {
    const media = { get volume() { return 1 }, set volume(_value: number) {} }
    expect(probeMediaVolume(media)).toBe(false)
  })
})

describe("getInitialOnlineState", () => {
  test("is online unless the browser says otherwise", () => {
    expect(getInitialOnlineState({ onLine: false })).toBe(false)
    expect(getInitialOnlineState({ onLine: true })).toBe(true)
    expect(getInitialOnlineState({})).toBe(true)
  })
})
