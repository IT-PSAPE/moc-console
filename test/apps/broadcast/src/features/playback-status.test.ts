import { describe, expect, test } from "vitest"
import { getPlaybackStatus, PLAYBACK_STATUS_LABELS } from "../../../../../apps/broadcast/src/features/playback-status"

describe("getPlaybackStatus", () => {
  test("is Ready, not Now playing, until playback has started", () => {
    const status = getPlaybackStatus({ hasStarted: false, isBuffering: false, isPlaying: false })
    expect(PLAYBACK_STATUS_LABELS[status]).toBe("Ready")
  })

  test("distinguishes playing, buffering and paused", () => {
    expect(getPlaybackStatus({ hasStarted: true, isBuffering: false, isPlaying: true })).toBe("playing")
    expect(getPlaybackStatus({ hasStarted: true, isBuffering: true, isPlaying: true })).toBe("buffering")
    expect(getPlaybackStatus({ hasStarted: true, isBuffering: false, isPlaying: false })).toBe("paused")
  })
})
