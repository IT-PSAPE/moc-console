import { afterEach, expect, test, vi } from "vitest"
import { probeMediaFile } from "../../../../packages/utils/src/probe-media-file"

afterEach(() => vi.unstubAllGlobals())

test("reads the measured media duration before cleanup resets it", async () => {
  const media = Object.assign(new EventTarget(), {
    duration: 1,
    removeAttribute: vi.fn(),
    load() { this.duration = Number.NaN },
  })
  vi.stubGlobal("document", { createElement: () => media })

  const result = probeMediaFile(new File(["media"], "track.flac", { type: "audio/flac" }), "audio")
  media.dispatchEvent(new Event("loadedmetadata"))

  await expect(result).resolves.toEqual({ durationSeconds: 1, isDecodable: true })
  expect(media.removeAttribute).toHaveBeenCalledWith("src")
  expect(media.duration).toBeNaN()
})
