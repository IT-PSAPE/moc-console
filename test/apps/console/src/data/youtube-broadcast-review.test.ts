import { beforeEach, describe, expect, test, vi } from "vitest"

const { youtubeApiFetch, fetchAuthenticatedChannelId, getYouTubeConnection } = vi.hoisted(() => ({
  youtubeApiFetch: vi.fn(),
  fetchAuthenticatedChannelId: vi.fn(),
  getYouTubeConnection: vi.fn(),
}))

vi.doMock("../../../../../apps/console/src/lib/youtube-client", () => ({ youtubeApiFetch, fetchAuthenticatedChannelId }))
vi.doMock("../../../../../apps/console/src/lib/moc-client", () => ({ moc: { streams: { getYouTubeConnection } } }))
const { fetchYouTubeBroadcasts: fetchBroadcastPages } = await import("../../../../../apps/console/src/data/fetch-youtube-broadcasts")
const { fetchYouTubeBroadcastReview } = await import("../../../../../apps/console/src/data/fetch-youtube-broadcast-review")

const connection = { workspaceId: "workspace", generation: "generation", channelId: "channel", channelTitle: "Review channel" }

function broadcast(id: string) {
  return { id, snippet: { title: `Broadcast ${id}` }, status: { privacyStatus: "unlisted", lifeCycleStatus: "ready" } }
}

beforeEach(() => {
  vi.clearAllMocks()
  getYouTubeConnection.mockResolvedValue(connection)
  fetchAuthenticatedChannelId.mockResolvedValue("channel")
  youtubeApiFetch.mockImplementation(async (path: string) => Response.json({ items: path.includes("broadcastStatus=active") ? [] : [broadcast("upcoming")] }))
})

describe("fetchYouTubeBroadcasts", () => {
  test("reads all pages for upcoming and active broadcasts with the receipt scope", async () => {
    const signal = new AbortController().signal
    youtubeApiFetch
      .mockResolvedValueOnce(Response.json({ items: [broadcast("first")], nextPageToken: "next" }))
      .mockResolvedValueOnce(Response.json({ items: [broadcast("second")] }))
      .mockResolvedValueOnce(Response.json({ items: [broadcast("active")] }))

    const result = await fetchBroadcastPages("workspace", "receipt-generation", signal)

    expect(result.map((item) => item.id)).toEqual(["first", "second", "active"])
    expect(youtubeApiFetch).toHaveBeenCalledTimes(3)
    expect(youtubeApiFetch.mock.calls.map(([path]) => path)).toEqual([
      expect.stringContaining("broadcastStatus=upcoming"),
      expect.stringContaining("pageToken=next"),
      expect.stringContaining("broadcastStatus=active"),
    ])
    for (const [, options] of youtubeApiFetch.mock.calls) {
      expect(options).toMatchObject({ workspaceId: "workspace", generation: "receipt-generation", signal })
      expect(options.method).toBeUndefined()
      expect(options.body).toBeUndefined()
      expect(options.json).toBeUndefined()
    }
  })

  test("rejects malformed pages instead of returning a definitive empty list", async () => {
    youtubeApiFetch.mockResolvedValue(Response.json({}))
    await expect(fetchBroadcastPages("workspace", "generation")).rejects.toThrow("incomplete broadcast list")
  })

  test("rejects repeated page tokens", async () => {
    youtubeApiFetch
      .mockResolvedValueOnce(Response.json({ items: [], nextPageToken: "repeat" }))
      .mockResolvedValueOnce(Response.json({ items: [], nextPageToken: "repeat" }))
    await expect(fetchBroadcastPages("workspace", "generation")).rejects.toThrow("repeated a broadcast page")
    expect(youtubeApiFetch).toHaveBeenCalledTimes(2)
  })
})

describe("fetchYouTubeBroadcastReview", () => {
  test("verifies workspace generation and authenticated channel before returning broadcasts", async () => {
    const signal = new AbortController().signal
    const result = await fetchYouTubeBroadcastReview("workspace", "generation", signal)

    expect(fetchAuthenticatedChannelId).toHaveBeenCalledWith("workspace", "generation", signal)
    expect(youtubeApiFetch).toHaveBeenCalledTimes(2)
    expect(getYouTubeConnection).toHaveBeenCalledTimes(2)
    expect(result).toMatchObject({ channelId: "channel", channelTitle: "Review channel", broadcasts: [{ id: "upcoming" }] })
  })

  test("does not list the current channel when the receipt generation is stale", async () => {
    getYouTubeConnection.mockResolvedValue({ ...connection, generation: "new-generation" })

    await expect(fetchYouTubeBroadcastReview("workspace", "receipt-generation", new AbortController().signal)).rejects.toThrow("connection changed")
    expect(fetchAuthenticatedChannelId).not.toHaveBeenCalled()
    expect(youtubeApiFetch).not.toHaveBeenCalled()
  })

  test("does not list broadcasts when the authenticated channel differs", async () => {
    fetchAuthenticatedChannelId.mockResolvedValue("different-channel")

    await expect(fetchYouTubeBroadcastReview("workspace", "generation", new AbortController().signal)).rejects.toThrow("does not match")
    expect(youtubeApiFetch).not.toHaveBeenCalled()
  })
})
