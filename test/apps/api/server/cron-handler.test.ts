import { describe, expect, it, vi } from "vitest"
import { createCronHandler } from "../../../../apps/api/server/cron-handler.js"
import type { ApiResponse } from "../../../../apps/api/server/http.js"

function mockResponse() {
  const response = { setHeader: vi.fn(), status: vi.fn(), json: vi.fn() } satisfies ApiResponse
  response.status.mockReturnValue(response)
  return response
}

const secret = "test-only-test-only-test-only-test-only"
const env = { MOC_ENABLE_SUPABASE_JOBS: "true", MOC_SUPABASE_CRON_SECRET: secret }
const headers = { authorization: `Bearer ${secret}` }

describe("Supabase Cron boundary", () => {
  it("does not run jobs without the switch and the correct secret", async () => {
    const uploads = vi.fn(async () => ({}))
    for (const [settings, credentials] of [[{}, headers], [env, {}], [env, { authorization: "Bearer wrong" }]] as const) {
      const response = mockResponse()
      await createCronHandler({ uploads }, settings)({ method: "POST", headers: credentials, query: { job: "uploads" } }, response)
      expect(response.status).toHaveBeenCalledWith(403)
    }
    expect(uploads).not.toHaveBeenCalled()
  })

  it("dispatches only the selected job and rejects unsafe selectors", async () => {
    const uploads = vi.fn(async () => ({ finalized: 2 }))
    const handler = createCronHandler({ uploads }, env)
    for (const job of ["constructor", ["uploads", "push"], "missing"]) {
      const response = mockResponse()
      await handler({ method: "POST", headers, query: { job } }, response)
      expect(response.status).toHaveBeenCalledWith(404)
    }
    const response = mockResponse()
    await handler({ method: "POST", headers, query: { job: "uploads" } }, response)
    expect(response.status).toHaveBeenCalledWith(200)
    expect(response.json).toHaveBeenCalledWith({ ok: true, finalized: 2 })
    expect(uploads).toHaveBeenCalledOnce()
  })
})
