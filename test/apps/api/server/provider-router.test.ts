import { describe, expect, test, vi } from "vitest"
import type { ApiResponse } from "../../../../apps/api/server/http"
import { createProviderRouter } from "../../../../apps/api/server/routes/provider-router"

async function route(family: "youtube" | "zoom", url: string) {
  const oauth = vi.fn(async () => undefined)
  const proxy = vi.fn(async () => undefined)
  const statuses: number[] = []
  const response: ApiResponse = { status(code) { statuses.push(code); return response }, json() {}, setHeader() {} }
  await createProviderRouter({ oauth, proxy }, family)({ method: "POST", url }, response)
  return { oauth, proxy, statuses }
}

describe("provider router", () => {
  test.each(["/api/zoom/oauth/webhook", "/api/zoom/_oauth?oauthAction=webhook"])("delivers Zoom's own callback from %s", async (url) => {
    const { oauth, statuses } = await route("zoom", url)
    expect(oauth).toHaveBeenCalledWith(expect.objectContaining({ query: { action: "webhook" } }), expect.anything())
    expect(statuses).toEqual([])
  })

  test("has no such callback for YouTube", async () => {
    const { oauth, proxy, statuses } = await route("youtube", "/api/youtube/oauth/webhook")
    expect(oauth).not.toHaveBeenCalled()
    expect(proxy).not.toHaveBeenCalled()
    expect(statuses).toEqual([404])
  })
})
