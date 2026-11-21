import { beforeEach, expect, test, vi } from "vitest"
import { ZoomReauthRequiredError } from "../../../../apps/api/server/zoom-oauth"

const provider = vi.fn()
const assertGeneration = vi.fn(async () => undefined)
vi.doMock("@moc/backend/integrations/connection-generation", () => ({ captureIntegrationGeneration: async () => "generation", assertIntegrationGeneration: assertGeneration }))
vi.doMock("@moc/backend/database", () => ({ withActor: async (_actor: unknown, work: (db: object) => Promise<void>) => work({}) }))
const markReauth = vi.fn(async () => true)
vi.doMock("../../../../apps/api/server/integration-access", () => ({ getIntegrationAccessToken: async () => "token", markIntegrationReauthRequiredForStoredToken: markReauth }))
vi.doMock("../../../../apps/api/server/provider-config", async (original) => ({ ...await original<typeof import("../../../../apps/api/server/provider-config")>(), fetchProvider: provider }))
const { proxyZoomApiRequest } = await import("../../../../apps/api/server/zoom-api")
beforeEach(() => vi.clearAllMocks())

test("a missing stored grant requests reconnection for exactly the credentials used", async () => {
  provider.mockResolvedValueOnce(Response.json({ code: 4711, message: "Invalid access token, does not contain scopes:[meeting:read:meeting]." }, { status: 400 }))
  await expect(proxyZoomApiRequest({ method: "GET", path: "/meetings/101", workspaceId: "workspace" })).rejects.toBeInstanceOf(ZoomReauthRequiredError)
  expect(markReauth).toHaveBeenCalledWith("zoom", "workspace", "token", undefined, "generation")
  expect(provider).toHaveBeenCalledOnce()
})

test("an ordinary resource permission failure is retained without marking the grant expired", async () => {
  provider.mockResolvedValueOnce(Response.json({ code: 3001, message: "This user is not allowed to access this resource." }, { status: 403 }))
  await expect(proxyZoomApiRequest({ method: "GET", path: "/meetings/101", workspaceId: "workspace" })).rejects.toMatchObject({ kind: "forbidden" })
  expect(markReauth).not.toHaveBeenCalled()
})
