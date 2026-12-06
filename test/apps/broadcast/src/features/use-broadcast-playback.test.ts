import type { Broadcast, BroadcastItem } from "@moc/types/broadcast/broadcast"
import type { ChangeEvent } from "react"
import * as React from "react"
import { beforeEach, describe, expect, vi, test } from "vitest"
import { settle } from "../../../../helpers/async"
import { HookRuntime, createMockReactModule } from "./test-hook-runtime"

vi.doMock("react", () => ({ ...React, ...createMockReactModule() }))

const { useBroadcastPlayback } = await import("../../../../../apps/broadcast/src/features/use-broadcast-playback")

type FakeMediaElement = {
  currentTime: number
  ended: boolean
  error: { code: number } | null
  loadCalls: number
  muted: boolean
  pauseCalls: number
  playCalls: number
  playResult: Promise<void> | undefined
  volume: number
  addEventListener: () => void
  removeEventListener: () => void
  load: () => void
  pause: () => void
  play: () => Promise<void>
}

function createItem(id: string, overrides: Partial<BroadcastItem> = {}): BroadcastItem {
  return {
    id,
    broadcastId: overrides.broadcastId ?? "broadcast-id",
    title: overrides.title ?? id,
    sortOrder: overrides.sortOrder ?? 0,
    storageBucket: "broadcasts",
    storagePath: `${id}.mp3`,
    publicUrl: overrides.publicUrl ?? `https://example.com/${id}.mp3`,
    mimeType: "audio/mpeg",
    fileSizeBytes: 1,
    durationSeconds: null,
    createdAt: "2026-09-04T00:00:00.000Z",
    ...overrides,
  }
}

function createBroadcast(id: string, itemIds: string[]): Broadcast {
  return {
    id,
    workspaceId: "workspace-id",
    createdBy: "user-id",
    title: `Broadcast ${id}`,
    description: "",
    slug: id,
    kind: "audio",
    createdAt: "2026-09-04T00:00:00.000Z",
    updatedAt: "2026-09-04T00:00:00.000Z",
    items: itemIds.map((itemId, index) => createItem(itemId, { broadcastId: id, sortOrder: index })),
  }
}

function createMediaElement(): FakeMediaElement {
  return {
    currentTime: 0,
    ended: false,
    error: null,
    loadCalls: 0,
    muted: false,
    pauseCalls: 0,
    playCalls: 0,
    playResult: undefined,
    volume: 1,
    addEventListener() {},
    removeEventListener() {},
    load() {
      this.loadCalls += 1
      this.ended = false
      this.error = null
      this.currentTime = 0
    },
    pause() {
      this.pauseCalls += 1
    },
    play() {
      this.playCalls += 1
      return this.playResult ?? Promise.resolve()
    },
  }
}

function createDocumentStub() {
  const listeners = new Map<string, Set<() => void>>()

  return {
    addEventListener(eventName: string, listener: () => void) {
      const currentListeners = listeners.get(eventName) ?? new Set<() => void>()
      currentListeners.add(listener)
      listeners.set(eventName, currentListeners)
    },
    removeEventListener(eventName: string, listener: () => void) {
      listeners.get(eventName)?.delete(listener)
    },
    dispatch(eventName: string) {
      for (const listener of listeners.get(eventName) ?? []) {
        listener()
      }
    },
    exitFullscreen() {
      return Promise.resolve()
    },
    fullscreenElement: null as Element | null,
  }
}

function renderPlayer(broadcast: Broadcast) {
  const runtime = new HookRuntime(useBroadcastPlayback, broadcast)
  const { actions } = runtime.render(broadcast)
  const firstElement = createMediaElement()
  const secondElement = createMediaElement()
  actions.setFirstMediaElement(firstElement as unknown as HTMLMediaElement)
  actions.setSecondMediaElement(secondElement as unknown as HTMLMediaElement)
  runtime.rerender()
  return { firstElement, runtime, secondElement }
}

describe("useBroadcastPlayback", () => {
  beforeEach(() => {
    globalThis.document = createDocumentStub() as unknown as Document
  })

  test("restarts the only queued item when moving to previous during playback", async () => {
    const { firstElement, runtime } = renderPlayer(createBroadcast("alpha", ["one"]))

    runtime.result?.actions.togglePlayback()
    runtime.rerender()
    await settle()
    runtime.rerender()

    const initialPlayCalls = firstElement.playCalls
    firstElement.currentTime = 18

    runtime.result?.actions.moveToPrevious()
    runtime.rerender()
    await settle()
    runtime.rerender()

    expect(runtime.result?.state.isPlaying).toBe(true)
    expect(firstElement.currentTime).toBe(0)
    expect(firstElement.playCalls).toBe(initialPlayCalls + 1)
  })

  test("restores the last non-zero volume when unmuting from zero", () => {
    const { runtime } = renderPlayer(createBroadcast("alpha", ["one"]))

    runtime.result?.actions.changeVolume({ currentTarget: { value: "0.35" } } as unknown as ChangeEvent<HTMLInputElement>)
    runtime.rerender()
    runtime.result?.actions.changeVolume({ currentTarget: { value: "0" } } as unknown as ChangeEvent<HTMLInputElement>)
    runtime.rerender()

    runtime.result?.actions.toggleMuted()
    runtime.rerender()

    expect(runtime.result?.state.isMuted).toBe(false)
    expect(runtime.result?.state.volume).toBe(0.35)
  })

  test("surfaces a media error and clears the playing state", async () => {
    const { firstElement, runtime } = renderPlayer(createBroadcast("alpha", ["one"]))

    runtime.result?.actions.togglePlayback()
    runtime.rerender()
    await settle()
    runtime.rerender()

    firstElement.error = { code: 2 }
    runtime.result?.actions.handleMediaError(firstElement as unknown as HTMLMediaElement)
    runtime.rerender()

    expect(runtime.result?.state.isPlaying).toBe(false)
    expect(runtime.result?.state.playbackError).toBe("This media could not be played.")
  })

  test("clears the finished item when a live update leaves the queue empty", () => {
    const broadcast = createBroadcast("alpha", ["one"])
    const { runtime } = renderPlayer(broadcast)

    runtime.render({ ...broadcast, items: [] })
    runtime.result?.actions.moveToNext()
    runtime.rerender()

    expect(runtime.result?.state.activeItem).toBeNull()
    expect(runtime.result?.state.isPlaying).toBe(false)
  })

  test("ignores interrupted playback after pausing", async () => {
    const { firstElement, runtime } = renderPlayer(createBroadcast("alpha", ["one"]))
    const play = Promise.withResolvers<void>()
    firstElement.playResult = play.promise
    runtime.result?.actions.togglePlayback()
    runtime.rerender().actions.togglePlayback()
    runtime.rerender()
    play.reject(new DOMException("Playback interrupted by a call to pause()", "AbortError"))
    await settle()

    const { state } = runtime.rerender()
    expect(state.isPlaying).toBe(false)
    expect(state.playbackError).toBeNull()
  })

  test("ignores interrupted playback after pausing and restarting", async () => {
    const { firstElement, runtime } = renderPlayer(createBroadcast("alpha", ["one"]))
    const firstPlay = Promise.withResolvers<void>()
    firstElement.playResult = firstPlay.promise

    runtime.result?.actions.togglePlayback()
    runtime.rerender().actions.togglePlayback()
    expect(runtime.rerender().state.isPlaying).toBe(false)
    expect(firstElement.playCalls).toBe(1)

    firstElement.playResult = undefined
    runtime.result?.actions.togglePlayback()
    runtime.rerender()
    firstPlay.reject(new DOMException("Playback interrupted by a call to pause()", "AbortError"))
    await settle()

    const { state } = runtime.rerender()
    expect(state.isPlaying).toBe(true)
    expect(state.playbackError).toBeNull()
    expect(firstElement.playCalls).toBe(2)
  })

  test("keeps the promoted deck playing when the previous play attempt rejects", async () => {
    const { firstElement, runtime, secondElement } = renderPlayer(createBroadcast("alpha", ["one", "two"]))
    const firstPlay = Promise.withResolvers<void>()
    firstElement.playResult = firstPlay.promise

    runtime.result?.actions.togglePlayback()
    runtime.rerender().actions.moveToNext()
    runtime.rerender()
    firstPlay.reject(new DOMException("Playback interrupted by a call to pause()", "AbortError"))
    await settle()

    const { state } = runtime.rerender()
    expect(state.activeDeck).toBe(1)
    expect(state.activeItemId).toBe("two")
    expect(state.isPlaying).toBe(true)
    expect(state.playbackError).toBeNull()
    expect(secondElement.playCalls).toBe(1)
    expect(secondElement.pauseCalls).toBe(0)
  })

  test("uses the refreshed queue when a natural handoff fails", async () => {
    const broadcast = createBroadcast("alpha", ["one", "two", "three"])
    const { firstElement, runtime, secondElement } = renderPlayer(broadcast)
    const pending = Promise.withResolvers<void>()
    secondElement.playResult = pending.promise
    runtime.result?.actions.togglePlayback()
    await settle()
    firstElement.ended = true
    runtime.rerender().actions.handleMediaEnded(firstElement as unknown as HTMLMediaElement)
    expect(runtime.rerender().state.activeItemId).toBe("two")

    const currentQueue = [broadcast.items[0]!, broadcast.items[1]!, createItem("four")]
    runtime.render({ ...broadcast, items: currentQueue })
    pending.reject(new DOMException("Unavailable", "NotSupportedError"))
    await settle()

    const { state } = runtime.rerender()
    expect(state.activeItemId).toBe("four")
    expect(state.isPlaying).toBe(true)
    expect(state.playbackError).toBeNull()
  })

  test("manual Next during a pending handoff keeps a deliberately chosen failure selected", async () => {
    const { firstElement, runtime, secondElement } = renderPlayer(createBroadcast("alpha", ["one", "two", "three"]))
    const automatedPlay = Promise.withResolvers<void>()
    const manualPlay = Promise.withResolvers<void>()
    secondElement.playResult = automatedPlay.promise
    runtime.result?.actions.togglePlayback()
    await settle()
    firstElement.ended = true
    runtime.rerender().actions.handleMediaEnded(firstElement as unknown as HTMLMediaElement)
    expect(runtime.rerender().state.activeItemId).toBe("two")

    firstElement.playResult = manualPlay.promise
    runtime.result?.actions.moveToNext()
    expect(runtime.rerender().state.activeItemId).toBe("three")
    automatedPlay.reject(new DOMException("Superseded", "AbortError"))
    manualPlay.reject(new DOMException("Unavailable", "NotSupportedError"))
    await settle()

    const { state } = runtime.rerender()
    expect(state.activeItemId).toBe("three")
    expect(state.isPlaying).toBe(false)
    expect(state.playbackError).toBe("This media could not be played.")
  })

  test("still reports a current play rejection from autoplay policy", async () => {
    const { firstElement, runtime } = renderPlayer(createBroadcast("alpha", ["one"]))
    const play = Promise.withResolvers<void>()
    firstElement.playResult = play.promise
    runtime.result?.actions.togglePlayback()
    runtime.rerender()
    play.reject(new DOMException("Permission denied", "NotAllowedError"))
    await settle()

    const { state } = runtime.rerender()
    expect(state.isPlaying).toBe(false)
    expect(state.playbackError).toBe("Playback needs a user interaction to continue.")
  })

  test("reloads a failed source before retrying and keeps its seek position", async () => {
    const { firstElement, runtime } = renderPlayer(createBroadcast("alpha", ["one"]))
    runtime.result?.actions.togglePlayback()
    runtime.rerender()
    firstElement.currentTime = 12
    firstElement.error = { code: 2 }
    runtime.result?.actions.handleMediaError(firstElement as unknown as HTMLMediaElement)
    runtime.rerender().actions.togglePlayback()
    await settle()

    const { state } = runtime.rerender()
    expect(firstElement.loadCalls).toBe(1)
    expect(firstElement.currentTime).toBe(12)
    expect(firstElement.playCalls).toBe(2)
    expect(state.isPlaying).toBe(true)
    expect(state.playbackError).toBeNull()
  })

  test("resumes a healthy source without reloading its buffered media", async () => {
    const { firstElement, runtime } = renderPlayer(createBroadcast("alpha", ["one"]))
    runtime.result?.actions.togglePlayback()
    runtime.rerender().actions.togglePlayback()
    firstElement.currentTime = 12
    runtime.rerender().actions.togglePlayback()
    await settle()

    const { state } = runtime.rerender()
    expect(firstElement.loadCalls).toBe(0)
    expect(firstElement.currentTime).toBe(12)
    expect(firstElement.playCalls).toBe(2)
    expect(state.isPlaying).toBe(true)
  })

  test("ignores a play rejection after the player unmounts", async () => {
    const { firstElement, runtime } = renderPlayer(createBroadcast("alpha", ["one"]))
    const play = Promise.withResolvers<void>()
    firstElement.playResult = play.promise
    runtime.result?.actions.togglePlayback()
    runtime.rerender()
    runtime.unmount()
    play.reject(new DOMException("Media element removed", "AbortError"))
    await settle()

    expect(runtime.rerender().state.playbackError).toBeNull()
  })

  test("follows the latest queue while paused and lets a playing item finish", () => {
    const broadcast = createBroadcast("alpha", ["one", "two"])
    const { runtime } = renderPlayer(broadcast)
    const updatedBroadcast = { ...broadcast, items: broadcast.items.slice(1) }

    runtime.result?.actions.togglePlayback()
    runtime.rerender()
    const renewed = runtime.render(updatedBroadcast)
    expect(renewed.state.activeItemId).toBe("one")
    renewed.actions.togglePlayback()
    const paused = runtime.rerender()
    expect(paused.state.activeItemId).toBe("two")
    paused.actions.togglePlayback()

    const { state } = runtime.rerender()
    expect(state.isPlaying).toBe(true)
    expect(state.activeItemId).toBe("two")
  })
})
