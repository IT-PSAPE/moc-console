import { describe, expect, test, vi } from "vitest"
import { bindMediaSessionHandlers, buildMediaMetadataInit, getSeekOffset, toPositionState, type MediaSessionHandlers } from "../../../../../apps/broadcast/src/features/media-session"

function createHandlers(): MediaSessionHandlers {
  return { nexttrack: vi.fn(), pause: vi.fn(), play: vi.fn(), previoustrack: vi.fn(), seekbackward: vi.fn(), seekforward: vi.fn(), seekto: vi.fn() }
}

describe("buildMediaMetadataInit", () => {
  test("uses the broadcast as album and as artist fallback", () => {
    expect(buildMediaMetadataInit({ artist: null, coverUrl: null, title: "Song" }, "Service")).toEqual({ title: "Song", artist: "Service", album: "Service", artwork: [] })
  })

  test("carries the artist and cover art", () => {
    const init = buildMediaMetadataInit({ artist: "Choir", coverUrl: "blob:cover", title: "Song" }, "Service")
    expect(init.artist).toBe("Choir")
    expect(init.artwork).toEqual([{ src: "blob:cover" }])
  })
})

describe("toPositionState", () => {
  test("clamps the position inside the duration", () => {
    expect(toPositionState(120, 100)).toEqual({ duration: 100, playbackRate: 1, position: 100 })
    expect(toPositionState(-5, 100)?.position).toBe(0)
  })

  test("is absent when the duration is unknown", () => {
    expect(toPositionState(1, 0)).toBeNull()
    expect(toPositionState(1, Number.NaN)).toBeNull()
    expect(toPositionState(1, Number.POSITIVE_INFINITY)).toBeNull()
  })
})

describe("getSeekOffset", () => {
  test("defaults to ten seconds", () => {
    expect(getSeekOffset(undefined)).toBe(10)
    expect(getSeekOffset({ action: "seekforward" })).toBe(10)
    expect(getSeekOffset({ action: "seekforward", seekOffset: 30 })).toBe(30)
  })
})

describe("bindMediaSessionHandlers", () => {
  test("registers every action, routes seek details, and clears on cleanup", () => {
    const registered = new Map<string, MediaSessionActionHandler | null>()
    const session = { setActionHandler: (action: MediaSessionAction, handler: MediaSessionActionHandler | null) => void registered.set(action, handler) }
    const handlers = createHandlers()

    const unbind = bindMediaSessionHandlers(session, handlers)
    expect([...registered.keys()].sort()).toEqual(["nexttrack", "pause", "play", "previoustrack", "seekbackward", "seekforward", "seekto"])

    registered.get("seekto")?.({ action: "seekto", seekTime: 42 })
    registered.get("seekbackward")?.({ action: "seekbackward" })
    registered.get("seekforward")?.({ action: "seekforward", seekOffset: 15 })
    expect(handlers.seekto).toHaveBeenCalledWith(42)
    expect(handlers.seekbackward).toHaveBeenCalledWith(10)
    expect(handlers.seekforward).toHaveBeenCalledWith(15)

    unbind()
    expect([...registered.values()].every((handler) => handler === null)).toBe(true)
  })

  test("skips unavailable steps and tolerates unsupported actions", () => {
    const registered: string[] = []
    const session = {
      setActionHandler: (action: MediaSessionAction) => {
        if (action === "seekto") throw new TypeError("unsupported")
        registered.push(action)
      },
    }

    bindMediaSessionHandlers(session, { ...createHandlers(), nexttrack: null, previoustrack: null })
    expect(registered).toEqual(["play", "pause", "seekbackward", "seekforward"])
  })
})
