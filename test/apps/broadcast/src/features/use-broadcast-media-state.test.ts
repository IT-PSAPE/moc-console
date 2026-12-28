import type { Broadcast, BroadcastItem } from "@moc/types/broadcast/broadcast"
import * as React from "react"
import { beforeEach, describe, expect, vi, test } from "vitest"
import { settle } from "../../../../helpers/async"
import { HookRuntime, createMockReactModule } from "./test-hook-runtime"

vi.doMock("react", () => ({ ...React, ...createMockReactModule() }))

const { useBroadcastPlayback } = await import("../../../../../apps/broadcast/src/features/use-broadcast-playback")

type Listener = () => void

class FakeMedia {
  currentTime = 0
  duration = 100
  ended = false
  error: { code: number } | null = null
  muted = false
  paused = true
  playCalls = 0
  readyState = 4
  volume = 1
  private listeners = new Map<string, Set<Listener>>()

  addEventListener(name: string, listener: Listener) {
    const current = this.listeners.get(name) ?? new Set<Listener>()
    current.add(listener)
    this.listeners.set(name, current)
  }

  removeEventListener(name: string, listener: Listener) {
    this.listeners.get(name)?.delete(listener)
  }

  emit(name: string) {
    for (const listener of this.listeners.get(name) ?? []) listener()
  }

  load() {
    this.error = null
  }

  pause() {
    this.paused = true
  }

  play() {
    this.playCalls += 1
    this.paused = false
    return Promise.resolve()
  }
}

function createItem(id: string, sortOrder: number): BroadcastItem {
  return {
    id,
    broadcastId: "b",
    title: id,
    sortOrder,
    storageBucket: "broadcasts",
    storagePath: `${id}.mp3`,
    publicUrl: `https://example.com/${id}.mp3`,
    mimeType: "audio/mpeg",
    fileSizeBytes: 1,
    durationSeconds: null,
    createdAt: "2026-09-04T00:00:00.000Z",
  }
}

function createBroadcast(ids: string[]): Broadcast {
  return {
    id: "b", workspaceId: "w", createdBy: "u", title: "B", description: "", slug: "b", kind: "audio",
    createdAt: "2026-09-04T00:00:00.000Z", updatedAt: "2026-09-04T00:00:00.000Z", items: ids.map(createItem),
  }
}

// Attach the decks while the queue is empty so the event effect re-runs once items arrive.
async function renderPlayer(ids: string[]) {
  const broadcast = createBroadcast(ids)
  const runtime = new HookRuntime(useBroadcastPlayback, broadcast)
  const { actions } = runtime.render({ ...broadcast, items: [] })
  const first = new FakeMedia()
  const second = new FakeMedia()
  actions.setFirstMediaElement(first as unknown as HTMLMediaElement)
  actions.setSecondMediaElement(second as unknown as HTMLMediaElement)
  runtime.render(broadcast)
  return { first, runtime, second }
}

async function start(runtime: HookRuntime<Broadcast, ReturnType<typeof useBroadcastPlayback>>) {
  runtime.result?.actions.togglePlayback()
  runtime.rerender()
  await settle()
  runtime.rerender()
}

describe("media state mirroring", () => {
  beforeEach(() => {
    globalThis.document = { addEventListener() {}, removeEventListener() {}, fullscreenElement: null } as unknown as Document
  })

  test("a pause from outside the page pauses the UI and a later play resumes it", async () => {
    const { first, runtime } = await renderPlayer(["one"])
    await start(runtime)
    expect(runtime.rerender().state.isPlaying).toBe(true)

    first.paused = true
    first.emit("pause")
    expect(runtime.rerender().state.isPlaying).toBe(false)

    first.paused = false
    first.emit("play")
    expect(runtime.rerender().state.isPlaying).toBe(true)
  })

  test("the pause that accompanies a natural end is not a user pause", async () => {
    const { first, runtime } = await renderPlayer(["one", "two"])
    await start(runtime)

    first.paused = true
    first.ended = true
    first.emit("pause")
    expect(runtime.rerender().state.isPlaying).toBe(true)
  })

  test("a stale play event after pausing does not restart the UI", async () => {
    const { first, runtime } = await renderPlayer(["one"])
    await start(runtime)
    runtime.result?.actions.togglePlayback()
    runtime.rerender()
    expect(first.paused).toBe(true)

    first.emit("play")
    expect(runtime.rerender().state.isPlaying).toBe(false)
  })

  test("buffering follows waiting and playing while the deck is on air", async () => {
    const { first, runtime } = await renderPlayer(["one"])
    await start(runtime)
    expect(runtime.rerender().state.isBuffering).toBe(false)

    vi.useFakeTimers()
    first.readyState = 1
    first.emit("waiting")
    vi.advanceTimersByTime(300)
    expect(runtime.rerender().state.isBuffering).toBe(true)

    first.readyState = 4
    first.emit("playing")
    expect(runtime.rerender().state.isBuffering).toBe(false)
    vi.useRealTimers()
  })

  test("a wait too short to notice, as while scrubbing, is not reported", async () => {
    const { first, runtime } = await renderPlayer(["one"])
    await start(runtime)
    vi.useFakeTimers()
    for (let seek = 0; seek < 5; seek++) {
      first.readyState = 1
      first.emit("waiting")
      vi.advanceTimersByTime(120)
      expect(runtime.rerender().state.isBuffering).toBe(false)
      first.readyState = 4
      first.emit("canplay")
    }
    vi.advanceTimersByTime(1000)
    expect(runtime.rerender().state.isBuffering).toBe(false)
    vi.useRealTimers()
  })

  test("does not report buffering while paused", async () => {
    const { first, runtime } = await renderPlayer(["one"])
    first.readyState = 0
    first.emit("waiting")
    expect(runtime.rerender().state.isBuffering).toBe(false)
  })

  test("stays Ready until playback starts", async () => {
    const { runtime } = await renderPlayer(["one"])
    expect(runtime.rerender().state.hasStarted).toBe(false)
    await start(runtime)
    expect(runtime.rerender().state.hasStarted).toBe(true)
  })

  test("choosing a queue item starts playback of that item", async () => {
    const { runtime } = await renderPlayer(["one", "two", "three"])
    expect(runtime.rerender().state.isPlaying).toBe(false)

    runtime.result?.actions.selectItem("three")
    runtime.rerender()
    await settle()
    const { state } = runtime.rerender()
    expect(state.activeItemId).toBe("three")
    expect(state.isPlaying).toBe(true)
  })

  test("choosing the current item while paused plays it without restarting the queue", async () => {
    const { first, runtime } = await renderPlayer(["one", "two"])
    runtime.result?.actions.selectItem("one")
    runtime.rerender()
    await settle()
    expect(runtime.rerender().state.isPlaying).toBe(true)
    expect(first.playCalls).toBe(1)
  })

  test("seeking clamps to the item and drives the media element", async () => {
    const { first, runtime } = await renderPlayer(["one"])
    first.emit("durationchange")
    runtime.rerender()
    runtime.result?.actions.seekTo(500)
    expect(first.currentTime).toBe(100)
    runtime.result?.actions.seekBy(-1000)
    expect(first.currentTime).toBe(0)
    runtime.result?.actions.seekBy(10)
    expect(first.currentTime).toBe(10)
  })

  test("resumePlayback restarts only after a failure", async () => {
    const { first, runtime } = await renderPlayer(["one"])
    await start(runtime)
    const calls = first.playCalls

    runtime.result?.actions.resumePlayback()
    runtime.rerender()
    expect(first.playCalls).toBe(calls)

    first.error = { code: 2 }
    runtime.result?.actions.handleMediaError(first as unknown as HTMLMediaElement)
    expect(runtime.rerender().state.isPlaying).toBe(false)
    runtime.result?.actions.resumePlayback()
    runtime.rerender()
    await settle()
    expect(runtime.rerender().state.isPlaying).toBe(true)
    expect(runtime.rerender().state.playbackError).toBeNull()
  })
})
