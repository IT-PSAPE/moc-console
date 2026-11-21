import * as React from "react"
import { beforeEach, describe, expect, vi, test } from "vitest"
import { HookRuntime, createMockReactModule } from "./test-hook-runtime"

vi.doMock("react", () => ({ ...React, ...createMockReactModule() }))

const { useBroadcastConnection } = await import("../../../../../apps/broadcast/src/features/use-broadcast-connection")

type Options = Parameters<typeof useBroadcastConnection>[0]

function createWindowStub() {
  const listeners = new Map<string, Set<() => void>>()
  return {
    addEventListener(name: string, listener: () => void) {
      listeners.set(name, (listeners.get(name) ?? new Set()).add(listener))
    },
    removeEventListener(name: string, listener: () => void) {
      listeners.get(name)?.delete(listener)
    },
    dispatch(name: string) {
      for (const listener of listeners.get(name) ?? []) listener()
    },
  }
}

describe("useBroadcastConnection", () => {
  let windowStub: ReturnType<typeof createWindowStub>
  const resume = vi.fn()

  beforeEach(() => {
    windowStub = createWindowStub()
    globalThis.window = windowStub as unknown as Window & typeof globalThis
    resume.mockClear()
  })

  function render(options: Partial<Options> = {}) {
    const runtime = new HookRuntime(useBroadcastConnection, { isPlaying: false, playbackError: null, resume, ...options })
    runtime.render({ isPlaying: false, playbackError: null, resume, ...options })
    return runtime
  }

  test("tracks offline and online", () => {
    const runtime = render()
    windowStub.dispatch("offline")
    expect(runtime.rerender().state.isOnline).toBe(false)
    windowStub.dispatch("online")
    expect(runtime.rerender().state.isOnline).toBe(true)
  })

  test("resumes playback that failed after dropping while playing", () => {
    const runtime = render({ isPlaying: true })
    windowStub.dispatch("offline")
    runtime.render({ isPlaying: false, playbackError: "This media could not be played.", resume })
    windowStub.dispatch("online")
    expect(resume).toHaveBeenCalledTimes(1)
  })

  test("leaves a deliberate pause alone", () => {
    const runtime = render({ isPlaying: true })
    windowStub.dispatch("offline")
    runtime.render({ isPlaying: false, playbackError: null, resume })
    windowStub.dispatch("online")
    expect(resume).not.toHaveBeenCalled()
  })

  test("does nothing when playback never started before the drop", () => {
    const runtime = render({ playbackError: "This media could not be played." })
    windowStub.dispatch("offline")
    runtime.rerender()
    windowStub.dispatch("online")
    expect(resume).not.toHaveBeenCalled()
  })
})
