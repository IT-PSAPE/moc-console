import assert from "node:assert/strict"
import { describe, it, vi } from "vitest"

import { ProviderUpstreamError } from "../../../../apps/api/server/provider-failure.js"
import { createYouTubeProxyHandler } from "../../../../apps/api/server/routes/youtube-proxy.js"

type CapturedResponse = {
  body: string | Uint8Array | undefined
  end: (body?: string | Uint8Array) => void
  headers: Record<string, string>
  setHeader: (name: string, value: string) => void
  statusCode: number
}

function createResponse(): CapturedResponse {
  const response: CapturedResponse = {
    body: undefined,
    end(body) {
      response.body = body
    },
    headers: {},
    setHeader(name, value) {
      response.headers[name] = value
    },
    statusCode: 200,
  }
  return response
}

const oldClientRequest = {
  body: '{"snippet":{"title":"Launch"}}',
  headers: {
    "content-type": "text/plain;charset=UTF-8",
    "x-moc-workspace": "workspace-1",
  },
  method: "POST",
  url: "/api/youtube/v3/_proxy?part=snippet&rewrittenPath=liveBroadcasts",
}

describe("YouTube proxy route", () => {
  it("dispatches old-client JSON text as application/json upstream", async () => {
    const response = createResponse()
    let upstreamBody: Buffer | undefined
    let upstreamContentType: string | null | undefined
    const handler = createYouTubeProxyHandler({
      authenticate: async () => ({ email: null, userId: "user-1" }),
      authorize: async () => undefined,
      proxyRequest: async ({ body, contentType }) => {
        upstreamBody = body
        upstreamContentType = contentType
        return Response.json({ id: "broadcast-1" })
      },
      rateLimit: async () => true,
    })

    await handler(oldClientRequest, response)

    assert.equal(response.statusCode, 200)
    assert.equal(upstreamContentType, "application/json")
    assert.equal(upstreamBody?.toString(), oldClientRequest.body)
    assert.deepEqual(JSON.parse(String(response.body)), { id: "broadcast-1" })
  })

  it("returns sanitized actionable 4xx details for upstream validation failures", async () => {
    const response = createResponse()
    const errorLog = vi.spyOn(console, "error").mockImplementation(() => undefined)
    const handler = createYouTubeProxyHandler({
      authenticate: async () => ({ email: null, userId: "user-1" }),
      authorize: async () => undefined,
      proxyRequest: async () => {
        throw new ProviderUpstreamError("invalid_request", "title")
      },
      rateLimit: async () => true,
    })

    try {
      await handler(oldClientRequest, response)
    } finally {
      errorLog.mockRestore()
    }

    assert.equal(response.statusCode, 400)
    assert.deepEqual(JSON.parse(String(response.body)), {
      code: "invalid_request",
      error: "Use a title between 1 and 100 characters and try again.",
    })
  })
})
