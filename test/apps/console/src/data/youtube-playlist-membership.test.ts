import { beforeEach, expect, test, vi } from "vitest"

const memberships = new Map<string, string[]>()
let failDelete = false
let loseInsertResponse = false
const events: string[] = []
const request = vi.fn(async (path: string, options: { method?: string }) => {
  const url = new URL(path, "https://youtube.test")
  if (options.method === "DELETE") {
    const id = url.searchParams.get("id") ?? ""
    events.push(`remove:${id}`)
    if (failDelete) { failDelete = false; return Response.json({ code: "upstream_failed", error: "Try again" }, { status: 503 }) }
    for (const [playlist, ids] of memberships) memberships.set(playlist, ids.filter((item) => item !== id))
    return new Response(null, { status: 204 })
  }
  const playlist = url.searchParams.get("playlistId") ?? ""
  expect(url.searchParams.get("videoId")).toBe("video")
  events.push(`read:${playlist}`)
  return Response.json({ items: (memberships.get(playlist) ?? []).map((id) => ({ id })) })
})
const add = vi.fn(async (playlist: string, video: string, workspace: string) => {
  expect(video).toBe("video")
  expect(workspace).toBe("workspace")
  events.push(`add:${playlist}`)
  memberships.set(playlist, [...(memberships.get(playlist) ?? []), `${playlist}-item`])
  if (loseInsertResponse) { loseInsertResponse = false; throw new TypeError("Lost insert response") }
})
vi.doMock("../../../../../apps/console/src/lib/youtube-client", () => ({ youtubeApiFetch: request, addVideoToPlaylist: add }))
const { changeVideoPlaylist } = await import("../../../../../apps/console/src/data/youtube-playlist-membership")

beforeEach(() => {
  vi.clearAllMocks()
  memberships.clear()
  memberships.set("old", ["old-item"])
  memberships.set("other", ["unrelated-item"])
  events.length = 0
  failDelete = false
  loseInsertResponse = false
})

test("moves confirmed membership by playlist item ID and leaves unrelated playlists alone", async () => {
  await changeVideoPlaylist("video", "old", "new", "workspace")
  expect(events).toEqual(["read:new", "add:new", "read:old", "remove:old-item"])
  expect(memberships.get("old")).toEqual([])
  expect(memberships.get("new")).toEqual(["new-item"])
  expect(memberships.get("other")).toEqual(["unrelated-item"])
})

test("retrying a partial move does not add a duplicate and completes the old removal", async () => {
  failDelete = true
  await expect(changeVideoPlaylist("video", "old", "new", "workspace")).rejects.toThrow("Try again")
  expect(memberships.get("old")).toEqual(["old-item"])
  await changeVideoPlaylist("video", "old", "new", "workspace")
  expect(add).toHaveBeenCalledOnce()
  expect(memberships.get("old")).toEqual([])
  expect(memberships.get("new")).toEqual(["new-item"])
})

test("a lost successful insert response is confirmed before removing the original membership", async () => {
  loseInsertResponse = true
  await changeVideoPlaylist("video", "old", "new", "workspace")
  expect(add).toHaveBeenCalledOnce()
  expect(events).toEqual(["read:new", "add:new", "read:new", "read:old", "remove:old-item"])
})

test("None removes existing memberships idempotently without inserting anything", async () => {
  await changeVideoPlaylist("video", "old", null, "workspace")
  await changeVideoPlaylist("video", "old", null, "workspace")
  expect(memberships.get("old")).toEqual([])
  expect(add).not.toHaveBeenCalled()
})
