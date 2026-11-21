import { beforeEach, expect, test, vi } from 'vitest'
import { ProviderUpstreamError } from '../../../../apps/api/server/provider-failure'

const token = vi.fn(async () => 'token')
const provider = vi.fn<(url: string, options?: RequestInit) => Promise<Response>>()
vi.doMock('../../../../apps/api/server/integration-access', () => ({ getIntegrationAccessToken: token, markIntegrationReauthRequiredForStoredToken: vi.fn() }))
vi.doMock('../../../../apps/api/server/provider-config', async (original) => ({ ...await original<typeof import('../../../../apps/api/server/provider-config')>(), fetchProvider: provider }))
vi.doMock('../../../../apps/api/server/integration-operation', () => ({ resolveIntegrationGeneration: async (_provider: string, _workspace: string, generation?: string) => generation ?? 'captured-generation', checkIntegrationGeneration: vi.fn() }))
const { proxyYouTubeApiRequest } = await import('../../../../apps/api/server/youtube-api')

beforeEach(() => {
  vi.clearAllMocks()
  provider.mockReset()
  provider.mockResolvedValue(Response.json({}))
})

test('forwards the exact If-Match condition through initial and token-refresh retries', async () => {
  provider.mockResolvedValueOnce(new Response('', { status: 401 })).mockResolvedValueOnce(Response.json({}))
  await proxyYouTubeApiRequest({ method: 'PUT', path: '/liveBroadcasts?part=snippet', body: Buffer.from('{"id":"broadcast"}'), contentType: 'application/json', workspaceId: 'workspace', ifMatch: '"provider-version"' })
  expect(provider).toHaveBeenCalledTimes(2)
  for (const call of provider.mock.calls) {
    expect(call[0]).toBe('https://www.googleapis.com/youtube/v3/liveBroadcasts?part=snippet')
    expect(call[1]?.headers).toMatchObject({ 'If-Match': '"provider-version"' })
  }
  expect(token).toHaveBeenLastCalledWith('youtube', 'workspace', { forceRefresh: true, generation: 'captured-generation' })
})

test('an upstream version mismatch is a conflict and never retries an unconditioned write', async () => {
  provider.mockResolvedValueOnce(new Response('', { status: 412 }))
  await expect(proxyYouTubeApiRequest({ method: 'PUT', path: '/liveBroadcasts?part=snippet', workspaceId: 'workspace', ifMatch: 'version' }))
    .rejects.toMatchObject({ kind: 'conflict', constructor: ProviderUpstreamError })
  expect(provider).toHaveBeenCalledOnce()
})
