import { beforeEach, describe, expect, it, vi } from "vitest"

const early = vi.hoisted(() => vi.fn())
const current = vi.hoisted(() => vi.fn())
vi.mock("@moc/sdk", () => ({ createMocClient: () => ({ workspaces: { directory: early } }) }))
vi.mock("../../../../../apps/console/src/lib/moc-client", () => ({ moc: { workspaces: { directory: current } } }))

import { fetchWorkspaceDirectory, workspaceDirectoryHeadStart } from "../../../../../apps/console/src/data/fetch-workspaces"

const directoryOf = (userId: string) => ({ workspaces: [], memberships: [{ userId, workspaceId: "w", role: null }] })

describe("workspace directory", () => {
  beforeEach(() => {
    early.mockReset()
    current.mockReset().mockResolvedValue(directoryOf("member"))
  })

  it("uses the early answer for the member it belongs to, once", async () => {
    early.mockResolvedValue(directoryOf("member"))
    workspaceDirectoryHeadStart.start()
    await fetchWorkspaceDirectory("member")
    expect(current).not.toHaveBeenCalled()
    await fetchWorkspaceDirectory("member")
    expect(current).toHaveBeenCalledOnce()
  })

  it("asks again when the early answer belongs to someone else", async () => {
    early.mockResolvedValue(directoryOf("someone-else"))
    workspaceDirectoryHeadStart.start()
    expect(await fetchWorkspaceDirectory("member")).toEqual(directoryOf("member"))
    expect(current).toHaveBeenCalledOnce()
  })

  it("asks again when the early request fails while it is awaited", async () => {
    early.mockRejectedValue(new Error("offline"))
    workspaceDirectoryHeadStart.start()
    expect(await fetchWorkspaceDirectory("member")).toEqual(directoryOf("member"))
  })

  it("asks again when the early answer is older than the invitation a link points to", async () => {
    early.mockResolvedValue(directoryOf("member"))
    workspaceDirectoryHeadStart.start()
    await fetchWorkspaceDirectory("member", "just-accepted")
    expect(current).toHaveBeenCalledOnce()
    workspaceDirectoryHeadStart.start()
    await fetchWorkspaceDirectory("member", "w")
    expect(current).toHaveBeenCalledOnce()
  })
})
