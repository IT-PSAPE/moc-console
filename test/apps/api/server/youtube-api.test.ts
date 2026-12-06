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

test.each([400, 415, 422])('maps YouTube validation status %i to an actionable request failure', async (status) => {
  provider.mockResolvedValueOnce(new Response(JSON.stringify({ error: { errors: [{ reason: 'invalidParameter' }] } }), { status }))

  await expect(proxyYouTubeApiRequest({ method: 'POST', path: '/liveBroadcasts?part=snippet', workspaceId: 'workspace' }))
    .rejects.toMatchObject({ kind: 'invalid_request', validationIssue: null })
  expect(provider).toHaveBeenCalledOnce()
})

test('maps an oversized YouTube request to a specific client action', async () => {
  provider.mockResolvedValueOnce(new Response('payload too large', { status: 413 }))

  await expect(proxyYouTubeApiRequest({ method: 'POST', path: '/thumbnails/set?videoId=video', workspaceId: 'workspace' }))
    .rejects.toMatchObject({ kind: 'invalid_request', validationIssue: 'payload_size' })
})

test.each([
  ['invalidTitle', 'title'],
  ['invalidDescription', 'description'],
  ['invalidEmbedSetting', 'embedding'],
  ['invalidScheduledStartTime', 'scheduled_start_time'],
  ['invalidLatencyPreferenceOptions', 'latency_preference'],
  ['titleRequired', 'title'],
  ['scheduledStartTimeRequired', 'scheduled_start_time'],
] as const)('recognizes the safe YouTube validation issue %s', async (reason, validationIssue) => {
  provider.mockResolvedValueOnce(new Response(JSON.stringify({ error: { errors: [{ reason }] } }), { status: 400 }))

  await expect(proxyYouTubeApiRequest({ method: 'POST', path: '/liveBroadcasts?part=snippet', workspaceId: 'workspace' }))
    .rejects.toMatchObject({ kind: 'invalid_request', validationIssue })
})

test('does not treat inherited object keys as documented validation reasons', async () => {
  provider.mockResolvedValueOnce(new Response(JSON.stringify({ error: { errors: [{ reason: 'toString' }] } }), { status: 400 }))

  await expect(proxyYouTubeApiRequest({ method: 'POST', path: '/liveBroadcasts?part=snippet', workspaceId: 'workspace' }))
    .rejects.toMatchObject({ kind: 'invalid_request', validationIssue: null })
})

test('keeps an unclassified upstream failure, quota response, and conflict distinct', async () => {
  provider.mockResolvedValueOnce(new Response('internal server error', { status: 500 }))
  await expect(proxyYouTubeApiRequest({ method: 'POST', path: '/liveBroadcasts?part=snippet', workspaceId: 'workspace' }))
    .rejects.toMatchObject({ kind: 'failed' })

  provider.mockResolvedValueOnce(Response.json({ error: { message: 'quota exceeded' } }, { status: 403 }))
  await expect(proxyYouTubeApiRequest({ method: 'POST', path: '/liveBroadcasts?part=snippet', workspaceId: 'workspace' }))
    .rejects.toMatchObject({ kind: 'rate_limited' })

  provider.mockResolvedValueOnce(new Response('', { status: 412 }))
  await expect(proxyYouTubeApiRequest({ method: 'PUT', path: '/liveBroadcasts?part=snippet', workspaceId: 'workspace' }))
    .rejects.toMatchObject({ kind: 'conflict' })
})
