import { renderToStaticMarkup } from "react-dom/server"
import { beforeEach, describe, expect, test, vi } from "vitest"

const seekBy = vi.fn()
const playbackContext = {
  state: { isBuffering: false, isPlaying: false, isSeekable: true },
  actions: { moveToNext: vi.fn(), moveToPrevious: vi.fn(), seekBy, togglePlayback: vi.fn() },
}

vi.doMock("../../../../../apps/broadcast/src/features/broadcast-playback-provider", () => ({
  useBroadcastPlaybackContext() {
    return playbackContext
  },
}))

const { Tooltip } = await import("../../../../../packages/ui/src/components/overlays/tooltip")
const { BroadcastTransport } = await import("../../../../../apps/broadcast/src/features/broadcast-transport")
const { BroadcastSkipButton } = await import("../../../../../apps/broadcast/src/features/broadcast-skip-button")

function renderTransport(): string {
  return renderToStaticMarkup(<Tooltip.Provider><BroadcastTransport /></Tooltip.Provider>)
}

beforeEach(() => {
  seekBy.mockClear()
  playbackContext.state.isSeekable = true
})

describe("on-screen skip buttons", () => {
  test("name the distance and direction", () => {
    const markup = renderTransport()

    expect(markup).toContain('aria-label="Back 10 seconds"')
    expect(markup).toContain('aria-label="Forward 10 seconds"')
  })

  test("sit either side of the previous, play and next controls", () => {
    const labels = [...renderTransport().matchAll(/aria-label="([^"]+)"/g)].map((match) => match[1])

    expect(labels).toEqual(["Back 10 seconds", "Previous item", "Play", "Next item", "Forward 10 seconds"])
  })

  test("are hidden while the duration is unknown, such as a live source", () => {
    playbackContext.state.isSeekable = false
    const labels = [...renderTransport().matchAll(/aria-label="([^"]+)"/g)].map((match) => match[1])

    expect(labels).toEqual(["Previous item", "Play", "Next item"])
  })

  test("reuse the player seek action with a signed offset", () => {
    const back = BroadcastSkipButton({ seconds: -10 }) as { props: { onClick: () => void } }
    const forward = BroadcastSkipButton({ seconds: 10 }) as { props: { onClick: () => void } }

    back.props.onClick()
    forward.props.onClick()

    expect(seekBy.mock.calls).toEqual([[-10], [10]])
  })
})
