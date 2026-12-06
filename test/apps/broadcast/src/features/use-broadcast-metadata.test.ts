import type { BroadcastItem } from "@moc/types/broadcast/broadcast"
import * as React from "react"
import { afterEach, beforeEach, expect, test, vi } from "vitest"
import { settle } from "../../../../helpers/async"
import { HookRuntime, createMockReactModule } from "./test-hook-runtime"

const readRange = vi.fn<(url: string) => Promise<Uint8Array>>()
const cropCoverBlob = vi.fn<(blob: Blob) => Promise<Blob | null>>(async (blob) => blob)
vi.doMock("react", () => ({ ...React, ...createMockReactModule() }))
vi.doMock("../../../../../apps/broadcast/src/lib/moc-client", () => ({ moc: { storage: { readRange } } }))
vi.doMock("../../../../../apps/broadcast/src/data/crop-cover-blob", () => ({ cropCoverBlob }))
vi.doMock("../../../../../apps/broadcast/src/features/id3-tag", () => ({
  readId3TagLength: () => 10,
  parseId3Tag: () => ({ title: "Embedded title", artist: "Artist", picture: { data: new Uint8Array([1]), mimeType: "image/png" } }),
}))
const { acquireItemMetadata } = await import("../../../../../apps/broadcast/src/data/fetch-item-metadata")
const { useBroadcastMetadata } = await import("../../../../../apps/broadcast/src/features/use-broadcast-metadata")

type Props = { items: BroadcastItem[]; activeItem?: BroadcastItem | null }
const resources: ReturnType<typeof acquireItemMetadata>[] = []
const players: HookRuntime<Props, ReturnType<typeof useBroadcastMetadata>>[] = []
let created = 0

function item(id: string, publicUrl = `/api/storage/broadcast-media/${id}.mp3`): BroadcastItem {
  return {
    id, broadcastId: "broadcast", title: id, sortOrder: 0, storageBucket: "broadcast-media",
    storagePath: id, publicUrl, mimeType: "audio/mpeg", fileSizeBytes: 10000,
    durationSeconds: 20, createdAt: "2026-11-18T00:00:00Z",
  }
}

function acquire(url: string): ReturnType<typeof acquireItemMetadata> {
  const resource = acquireItemMetadata(url)
  resources.push(resource)
  return resource
}

function useMetadata({ items, activeItem }: Props): ReturnType<typeof useBroadcastMetadata> {
  return useBroadcastMetadata(items, activeItem)
}

function renderPlayer(props: Props): HookRuntime<Props, ReturnType<typeof useBroadcastMetadata>> {
  const player = new HookRuntime(useMetadata, props)
  players.push(player)
  player.render(props)
  return player
}

beforeEach(() => {
  vi.useFakeTimers()
  readRange.mockReset().mockResolvedValue(new Uint8Array(16))
  cropCoverBlob.mockClear()
  created = 0
  vi.spyOn(URL, "createObjectURL").mockImplementation(() => `blob:cover-${++created}`)
  vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => undefined)
})

afterEach(() => {
  for (const player of players.splice(0)) player.unmount()
  for (const resource of resources.splice(0)) resource.release()
  vi.runAllTimers()
  vi.useRealTimers()
  vi.restoreAllMocks()
})

test("shares an artwork read until every consumer releases it", async () => {
  const first = acquire("shared.mp3")
  const second = acquire("shared.mp3")
  expect(first.read()).toBe(second.read())
  const metadata = await first.read()
  expect(readRange).toHaveBeenCalledOnce()
  expect(metadata?.coverUrl).toBe("blob:cover-1")

  first.release()
  vi.runAllTimers()
  expect(URL.revokeObjectURL).not.toHaveBeenCalled()
  second.release()
  vi.runAllTimers()
  expect(URL.revokeObjectURL).toHaveBeenCalledExactlyOnceWith("blob:cover-1")
})

test("retains artwork across an immediate effect cleanup and reacquisition", async () => {
  const first = acquire("retained.mp3")
  await first.read()
  first.release()
  const second = acquire("retained.mp3")
  expect((await second.read())?.coverUrl).toBe("blob:cover-1")
  vi.runAllTimers()
  expect(readRange).toHaveBeenCalledOnce()
  expect(URL.revokeObjectURL).not.toHaveBeenCalled()
})

test("retries failed decoration reads instead of caching an empty result", async () => {
  readRange.mockRejectedValueOnce(new Error("Temporarily unavailable"))
  const first = acquire("retry.mp3")

  expect(await first.read()).toBeNull()
  first.release()
  const retry = acquire("retry.mp3")
  expect((await retry.read())?.coverUrl).toBe("blob:cover-1")
  expect(readRange).toHaveBeenCalledTimes(2)
})

test("keeps embedded text and the generic cover when artwork cannot be decoded", async () => {
  cropCoverBlob.mockResolvedValueOnce(null)
  const resource = acquire("invalid-art.mp3")

  expect(await resource.read()).toEqual({ title: "Embedded title", artist: "Artist", coverUrl: null })
  expect(URL.createObjectURL).not.toHaveBeenCalled()
  await resource.read()
  expect(readRange).toHaveBeenCalledOnce()
})

test("releases artwork produced by a read that finishes after unmount", async () => {
  const pending = Promise.withResolvers<Uint8Array>()
  readRange.mockReturnValueOnce(pending.promise)
  const player = renderPlayer({ items: [item("late")] })
  player.unmount()
  vi.runAllTimers()
  pending.resolve(new Uint8Array(16))
  await settle()
  expect(URL.createObjectURL).toHaveBeenCalledOnce()
  expect(URL.revokeObjectURL).toHaveBeenCalledExactlyOnceWith("blob:cover-1")
})

test("keeps removed active artwork until playback moves on, then prunes it", async () => {
  const opening = item("opening")
  const closing = item("closing")
  const player = renderPlayer({ items: [opening, closing], activeItem: opening })
  await settle()
  expect(player.rerender().get(opening.id)?.coverUrl).toBe("blob:cover-1")

  player.render({ items: [closing], activeItem: opening })
  await settle()
  vi.runAllTimers()
  expect(player.rerender().get(opening.id)?.coverUrl).toBe("blob:cover-1")
  expect(readRange).toHaveBeenCalledTimes(2)
  expect(URL.revokeObjectURL).not.toHaveBeenCalled()

  player.render({ items: [closing], activeItem: closing })
  await settle()
  vi.runAllTimers()
  const display = player.rerender()
  expect([...display.keys()]).toEqual([closing.id])
  expect(URL.revokeObjectURL).toHaveBeenCalledExactlyOnceWith("blob:cover-1")
})

test("ignores a removed read that finishes after a replacement playlist", async () => {
  const pending = Promise.withResolvers<Uint8Array>()
  readRange.mockReturnValueOnce(pending.promise)
  const player = renderPlayer({ items: [item("old")] })
  const replacement = item("replacement")
  player.render({ items: [replacement] })
  await settle()
  vi.runAllTimers()
  pending.resolve(new Uint8Array(16))
  await settle()
  const display = player.rerender()
  expect([...display.keys()]).toEqual([replacement.id])
  expect(display.get(replacement.id)?.coverUrl).toBe("blob:cover-1")
  expect(URL.revokeObjectURL).toHaveBeenCalledExactlyOnceWith("blob:cover-2")
})

test("retries a transient metadata failure while an unchanged playlist stays mounted", async () => {
  readRange.mockRejectedValueOnce(new Error("Connection unavailable"))
  const opening = item("recover")
  const player = renderPlayer({ items: [opening] })
  await settle()
  expect(player.rerender().get(opening.id)?.coverUrl).toBeNull()

  vi.advanceTimersByTime(30_000)
  await settle()
  expect(player.rerender().get(opening.id)?.coverUrl).toBe("blob:cover-1")
  expect(readRange).toHaveBeenCalledTimes(2)
})
