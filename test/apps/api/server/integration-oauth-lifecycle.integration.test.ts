import { randomUUID } from 'node:crypto'
import { Pool } from 'pg'
import { afterAll, beforeAll, beforeEach, describe, expect, test, vi } from 'vitest'
import type { ApiHandler } from '../../../../apps/api/server/route-dispatch'
import type { ApiResponse } from '../../../../apps/api/server/http'
import type { IntegrationProvider } from '../../../../apps/api/server/integration-oauth-store'
import { deferred } from '../../../helpers/async'

const mocks = vi.hoisted(() => ({ actor: { userId: '', email: 'oauth@example.test', sessionId: 'session-alice' }, exchange: vi.fn(), revoke: vi.fn(), rateAllowed: true }))
vi.mock('../../../../apps/api/server/auth-guard', async original => ({ ...await original<typeof import('../../../../apps/api/server/auth-guard')>(), requireAuthenticatedSession: async () => mocks.actor }))
vi.mock('../../../../apps/api/server/oauth-rate-limit', () => ({ allowOAuthMutation: async (response: ApiResponse) => {
  if (!mocks.rateAllowed) response.status(429).json({ error: 'Rate limited' })
  return mocks.rateAllowed
} }))
vi.mock('../../../../apps/api/server/youtube-oauth', async original => ({
  ...await original<typeof import('../../../../apps/api/server/youtube-oauth')>(),
  resolveYouTubeOAuthConfig: () => ({ clientId: 'fixture', clientSecret: 'fixture' }),
  exchangeYouTubeCode: async (_config: unknown, code: string) => mocks.exchange('youtube', code),
  revokeYouTubeToken: async (token: string) => mocks.revoke('youtube', token),
}))
vi.mock('../../../../apps/api/server/zoom-oauth', async original => ({
  ...await original<typeof import('../../../../apps/api/server/zoom-oauth')>(),
  resolveZoomOAuthConfig: () => ({ clientId: 'fixture', clientSecret: 'fixture' }),
  exchangeZoomCode: async (_config: unknown, code: string) => mocks.exchange('zoom', code),
  revokeZoomAccessToken: async (_config: unknown, token: string) => mocks.revoke('zoom', token),
}))

const { createIntegrationOAuthStartHandler } = await import('../../../../apps/api/server/integration-oauth-start')
const { saveIntegrationConnection, getIntegrationTokens, tryAcquireIntegrationRefreshLock, completeIntegrationTokenRefresh, markIntegrationReauthRequiredIfRefreshTokenMatches } = await import('../../../../apps/api/server/integration-oauth-store')
const { captureIntegrationGeneration, assertIntegrationGeneration } = await import('../../../../packages/backend/src/integrations/connection-generation')
const { withActor } = await import('../../../../packages/backend/src/database')
const { default: exchangeYouTube } = await import('../../../../apps/api/server/handlers/youtube/oauth/exchange')
const { default: exchangeZoom } = await import('../../../../apps/api/server/handlers/zoom/oauth/exchange')
const { default: revokeYouTube } = await import('../../../../apps/api/server/handlers/youtube/oauth/revoke')
const { default: revokeZoom } = await import('../../../../apps/api/server/handlers/zoom/oauth/revoke')
const databaseUrl = process.env.MOC_TEST_DATABASE_URL
const localDatabase = databaseUrl && ['127.0.0.1', 'localhost', '[::1]'].includes(new URL(databaseUrl).hostname)
const suite = localDatabase ? describe : describe.skip
const pool = localDatabase ? new Pool({ connectionString: databaseUrl }) : null
const alice = randomUUID()
const bob = randomUUID()
const workspaceA = randomUUID()
const workspaceB = randomUUID()
const roleId = randomUUID()
const redirectUri = 'https://console.example.test/account/settings'
const originalOrigin = process.env.MOC_CONSOLE_ORIGIN
const originalZoomRedirect = process.env.ZOOM_REDIRECT_URI
type Reply = { statusCode: number; body: Record<string, unknown> }

async function call(handler: ApiHandler, body: Record<string, unknown>): Promise<Reply> {
  const reply: Reply & ApiResponse = { statusCode: 200, body: {}, setHeader() {},
    status(code) { reply.statusCode = code; return reply }, json(value) { reply.body = value as Record<string, unknown> }, end() {},
  }
  await handler({ method: 'POST', headers: { cookie: 'fixture-session', origin: 'https://console.example.test' }, body }, reply)
  return reply
}

async function start(provider: IntegrationProvider, workspaceId = workspaceA): Promise<string> {
  const reply = await call(createIntegrationOAuthStartHandler(provider), { workspaceId, redirectUri })
  expect(reply.statusCode).toBe(200)
  return String(reply.body.state)
}

function result(provider: IntegrationProvider, code: string) {
  return { access_token: `access-${code}`, refresh_token: `refresh-${code}`, expires_in: 3600,
    ...(provider === 'youtube' ? { channel: { channelId: code, channelTitle: code } }
      : { userInfo: { zoomUserId: code, email: 'zoom@example.test', displayName: code } }),
  }
}

async function seed(provider: IntegrationProvider): Promise<void> {
  const metadata = provider === 'youtube'
    ? { provider, connection: { channelId: 'old-account', channelTitle: 'Old channel', connectedBy: alice } } as const
    : { provider, connection: { zoomUserId: 'old-account', email: 'old@example.test', displayName: 'Old Zoom', connectedBy: alice } } as const
  await saveIntegrationConnection(workspaceA, metadata, { accessToken: 'old-access', refreshToken: 'old-refresh', tokenExpiresAt: '2030-01-01T00:00:00Z' })
}

suite('provider OAuth lifecycle through real PostgreSQL transactions', { timeout: 15_000 }, () => {
  beforeAll(async () => {
    if (!pool) return
    process.env.DATABASE_URL = databaseUrl
    process.env.MOC_CONSOLE_ORIGIN = 'https://console.example.test'
    process.env.ZOOM_REDIRECT_URI = redirectUri
    for (const userId of [alice, bob]) {
      await pool.query('INSERT INTO moc_auth."user"(id,name,email,email_verified) VALUES($1,\'OAuth\',$2,true)', [userId, `${userId}@example.test`])
      await pool.query('INSERT INTO public.users(id,name,surname,email) VALUES($1,\'OAuth\',\'Test\',$2)', [userId, `${userId}@example.test`])
    }
    await pool.query('INSERT INTO public.roles(id,name,can_create,can_read,can_update,can_delete,can_manage_roles) VALUES($1,$2,true,true,true,true,true)', [roleId, `oauth-manager-${roleId}`])
    for (const workspaceId of [workspaceA, workspaceB]) {
      await pool.query('INSERT INTO public.workspaces(id,name,slug) VALUES($1,$2,$3)', [workspaceId, `OAuth lifecycle ${workspaceId}`, `oauth-${workspaceId}`])
      for (const userId of [alice, bob]) await pool.query('INSERT INTO public.workspace_users(workspace_id,user_id,role_id) VALUES($1,$2,$3)', [workspaceId, userId, roleId])
    }
  })

  beforeEach(async () => {
    mocks.actor = { userId: alice, email: 'alice@example.test', sessionId: 'session-alice' }
    mocks.rateAllowed = true
    mocks.exchange.mockReset().mockImplementation(async (provider: IntegrationProvider, code: string) => result(provider, code))
    mocks.revoke.mockReset().mockResolvedValue(undefined)
    if (!pool) return
    await pool.query('DELETE FROM public.zoom_meetings WHERE workspace_id=ANY($1::uuid[])', [[workspaceA, workspaceB]])
    await pool.query('DELETE FROM public.streams WHERE workspace_id=ANY($1::uuid[])', [[workspaceA, workspaceB]])
    await pool.query('DELETE FROM public.youtube_connections WHERE workspace_id=ANY($1::uuid[])', [[workspaceA, workspaceB]])
    await pool.query('DELETE FROM public.zoom_connections WHERE workspace_id=ANY($1::uuid[])', [[workspaceA, workspaceB]])
    await pool.query('DELETE FROM moc_private.integration_oauth_tokens WHERE workspace_id=ANY($1::uuid[])', [[workspaceA, workspaceB]])
    await pool.query('DELETE FROM moc_private.integration_oauth_lifecycles WHERE workspace_id=ANY($1::uuid[])', [[workspaceA, workspaceB]])
    await pool.query('UPDATE moc_private.integration_oauth_revocations SET lease_id=NULL,lease_until=NULL')
  })

  afterAll(async () => {
    if (pool) {
      await pool.query('UPDATE public.roles SET can_manage_roles=false WHERE id=$1', [roleId])
      await pool.query('DELETE FROM public.workspaces WHERE id=ANY($1::uuid[])', [[workspaceA, workspaceB]])
      await pool.query('DELETE FROM moc_auth."user" WHERE id=ANY($1::uuid[])', [[alice, bob]])
      await pool.query('DELETE FROM public.roles WHERE id=$1', [roleId])
      await pool.end()
    }
    if (originalOrigin === undefined) delete process.env.MOC_CONSOLE_ORIGIN
    else process.env.MOC_CONSOLE_ORIGIN = originalOrigin
    if (originalZoomRedirect === undefined) delete process.env.ZOOM_REDIRECT_URI
    else process.env.ZOOM_REDIRECT_URI = originalZoomRedirect
  })

  for (const provider of ['youtube', 'zoom'] as const) {
    const exchange = provider === 'youtube' ? exchangeYouTube : exchangeZoom
    const revoke = provider === 'youtube' ? revokeYouTube : revokeZoom

    test(`${provider}: binds state to provider, workspace, initiating user and exact session`, async () => {
      const state = await start(provider)
      const body = { workspaceId: workspaceA, redirectUri, state, code: 'new-account' }
      expect((await call(exchange, { ...body, workspaceId: workspaceB })).statusCode).toBe(409)
      mocks.actor = { ...mocks.actor, userId: bob }
      expect((await call(exchange, body)).statusCode).toBe(409)
      mocks.actor = { ...mocks.actor, userId: alice, sessionId: 'another-alice-session' }
      expect((await call(exchange, body)).statusCode).toBe(409)
      expect(mocks.exchange).not.toHaveBeenCalled()
      mocks.actor.sessionId = 'session-alice'
      expect((await call(exchange, body)).statusCode).toBe(200)
      expect((await call(exchange, body)).statusCode).toBe(409)
      expect(mocks.exchange).toHaveBeenCalledOnce()
      const connection = await pool!.query(`SELECT connected_by FROM public.${provider === 'youtube' ? 'youtube_connections' : 'zoom_connections'} WHERE workspace_id=$1`, [workspaceA])
      expect(connection.rows).toEqual([{ connected_by: alice }])
    })

    test(`${provider}: rejects expired attempts, permission denial and rate limits before provider I/O`, async () => {
      const state = await start(provider)
      await pool!.query('UPDATE moc_private.integration_oauth_lifecycles SET attempt_expires_at=now()-interval \'1 second\' WHERE provider=$1 AND workspace_id=$2', [provider, workspaceA])
      const body = { workspaceId: workspaceA, redirectUri, state, code: 'new-account' }
      expect((await call(exchange, body)).statusCode).toBe(409)
      mocks.actor.userId = randomUUID()
      expect((await call(exchange, body)).statusCode).toBe(403)
      mocks.actor.userId = alice
      mocks.rateAllowed = false
      expect((await call(exchange, body)).statusCode).toBe(429)
      expect(mocks.exchange).not.toHaveBeenCalled()
    })

    test(`${provider}: a late exchange cannot reconnect after disconnect`, async () => {
      await seed(provider)
      const state = await start(provider)
      const entered = deferred<void>()
      const held = deferred<void>()
      mocks.exchange.mockImplementationOnce(async () => { entered.resolve(); await held.promise; return result(provider, 'late-account') })
      const pending = call(exchange, { workspaceId: workspaceA, redirectUri, state, code: 'late' })
      await entered.promise
      expect((await call(revoke, { workspaceId: workspaceA })).statusCode).toBe(200)
      held.resolve()
      expect((await pending).statusCode).toBe(409)
      expect((await pool!.query('SELECT 1 FROM moc_private.integration_oauth_tokens WHERE provider=$1 AND workspace_id=$2', [provider, workspaceA])).rows).toHaveLength(0)
    })

    test(`${provider}: a held remote revoke blocks new grants until revocation completes`, async () => {
      await seed(provider)
      const entered = deferred<void>()
      const held = deferred<void>()
      const grants = new Map([['old-access', true]])
      mocks.revoke.mockImplementationOnce(async () => { entered.resolve(); await held.promise; for (const token of grants.keys()) grants.set(token, false) })
      const disconnecting = call(revoke, { workspaceId: workspaceA })
      await entered.promise
      for (const workspaceId of [workspaceA, workspaceB]) {
        expect((await call(createIntegrationOAuthStartHandler(provider), { workspaceId, redirectUri })).statusCode).toBe(409)
      }
      expect(mocks.exchange).not.toHaveBeenCalled()
      held.resolve()
      expect((await disconnecting).statusCode).toBe(200)
      expect(grants.get('old-access')).toBe(false)
      const state = await start(provider)
      mocks.exchange.mockImplementationOnce(async () => { grants.set('access-new-account', true); return result(provider, 'new-account') })
      expect((await call(exchange, { workspaceId: workspaceA, redirectUri, state, code: 'new-account' })).statusCode).toBe(200)
      const tokens = await pool!.query('SELECT access_token FROM moc_private.integration_oauth_tokens WHERE provider=$1 AND workspace_id=$2', [provider, workspaceA])
      expect(grants.get(tokens.rows[0]?.access_token)).toBe(true)
    })

    test(`${provider}: uncertain revocation keeps the bounded reconnect lease`, async () => {
      await seed(provider)
      mocks.revoke.mockRejectedValueOnce(new Error('Connection interrupted'))
      expect((await call(revoke, { workspaceId: workspaceA })).body.providerRevocationFailed).toBe(true)
      expect((await call(createIntegrationOAuthStartHandler(provider), { workspaceId: workspaceA, redirectUri })).statusCode).toBe(409)
      expect((await pool!.query('SELECT 1 FROM moc_private.integration_oauth_tokens WHERE provider=$1 AND workspace_id=$2', [provider, workspaceA])).rowCount).toBe(0)
      await pool!.query('UPDATE moc_private.integration_oauth_revocations SET lease_until=clock_timestamp()-interval \'1 second\' WHERE provider=$1', [provider])
      expect((await start(provider)).startsWith(`${provider}.`)).toBe(true)
    })
  }

  test('project-wide YouTube revocation fences a previously issued but held grant in another workspace', async () => {
    await seed('youtube')
    const state = await start('youtube', workspaceB)
    const entered = deferred<void>()
    const held = deferred<void>()
    let grantAlive = true
    mocks.exchange.mockImplementationOnce(async () => { entered.resolve(); await held.promise; return result('youtube', 'other-workspace-grant') })
    mocks.revoke.mockImplementationOnce(async () => { grantAlive = false })
    const exchange = call(exchangeYouTube, { workspaceId: workspaceB, redirectUri, state, code: 'other' })
    await entered.promise
    expect((await call(revokeYouTube, { workspaceId: workspaceA })).statusCode).toBe(200)
    expect(grantAlive).toBe(false)
    held.resolve()
    expect((await exchange).statusCode).toBe(409)
    expect((await pool!.query('SELECT 1 FROM public.youtube_connections WHERE workspace_id=$1', [workspaceB])).rowCount).toBe(0)
  })

  test('old refresh leases cannot update a replacement even when token strings are reused', async () => {
    await seed('youtube')
    const oldGeneration = await captureIntegrationGeneration('youtube', workspaceA)
    const lease = randomUUID()
    expect(await tryAcquireIntegrationRefreshLock('youtube', workspaceA, 'old-refresh', lease, '2030-01-01T00:00:00Z', oldGeneration)).toBe(true)
    await start('youtube')
    const generation = await captureIntegrationGeneration('youtube', workspaceA)
    await saveIntegrationConnection(workspaceA, { provider: 'youtube', connection: { channelId: 'old-account', channelTitle: 'Replacement', connectedBy: alice } }, { accessToken: 'old-access', refreshToken: 'old-refresh', tokenExpiresAt: '2030-01-01T00:00:00Z' }, generation)
    await expect(getIntegrationTokens('youtube', workspaceA, oldGeneration)).rejects.toThrow('connection changed')
    await expect(completeIntegrationTokenRefresh('youtube', workspaceA, 'old-refresh', lease, { accessToken: 'obsolete', refreshToken: 'old-refresh', tokenExpiresAt: '2031-01-01T00:00:00Z' }, oldGeneration)).rejects.toThrow('connection changed')
    await expect(markIntegrationReauthRequiredIfRefreshTokenMatches('youtube', workspaceA, 'old-refresh', oldGeneration)).rejects.toThrow('connection changed')
    expect((await pool!.query('SELECT status FROM public.youtube_connections WHERE workspace_id=$1', [workspaceA])).rows).toEqual([{ status: 'active' }])
  })

  test('same-channel reconnection retains its valid playlist preset', async () => {
    await seed('youtube')
    const preset = { title: 'Reusable title', playlistId: 'same-channel-playlist' }
    await pool!.query('UPDATE public.youtube_connections SET presets=$2::jsonb WHERE workspace_id=$1', [workspaceA, JSON.stringify(preset)])
    const state = await start('youtube')
    expect((await call(exchangeYouTube, { workspaceId: workspaceA, redirectUri, state, code: 'old-account' })).statusCode).toBe(200)
    expect((await pool!.query('SELECT presets FROM public.youtube_connections WHERE workspace_id=$1', [workspaceA])).rows[0]?.presets).toEqual(preset)
  })

  test('channel replacement retires only unfinished streams, preserves delivery receipts and clears the old playlist preset', async () => {
    await seed('youtube')
    await pool!.query('UPDATE public.youtube_connections SET presets=$2::jsonb WHERE workspace_id=$1', [workspaceA, JSON.stringify({ title: 'Reusable title', playlistId: 'old-private-playlist' })])
    const unfinished = randomUUID()
    const completed = randomUUID()
    await pool!.query("INSERT INTO public.streams(id,workspace_id,youtube_broadcast_id,youtube_stream_id,title,stream_status,created_by) VALUES($1::uuid,$3,($1::uuid)::text,'ingestion','Unfinished','ready',$4),($2::uuid,$3,($2::uuid)::text,'ingestion','History','complete',$4)", [unfinished, completed, workspaceA, alice])
    const claim = randomUUID()
    await pool!.query("INSERT INTO public.notification_deliveries(workspace_id,event_key,event_type,scope,destination_key,chat_id,text,status,entity_type,entity_id,claim_token,destination_origin) VALUES($1,$2,'stream.created','group','group:fixture-chat','fixture-chat','Private title','processing','stream',$3,$4,'explicit')", [workspaceA, `stream.created:${unfinished}`, unfinished, claim])
    const generation = await captureIntegrationGeneration('youtube', workspaceA)
    await saveIntegrationConnection(workspaceA, { provider: 'youtube', connection: { channelId: 'new-channel', channelTitle: 'New channel', connectedBy: alice } }, { accessToken: 'new-access', refreshToken: 'new-refresh', tokenExpiresAt: '2030-01-01T00:00:00Z' }, generation)
    expect((await pool!.query('SELECT id FROM public.streams WHERE workspace_id=$1', [workspaceA])).rows).toEqual([{ id: completed }])
    expect((await pool!.query('SELECT presets FROM public.youtube_connections WHERE workspace_id=$1', [workspaceA])).rows[0]?.presets).toEqual({ title: 'Reusable title', playlistId: null })
    expect((await pool!.query('SELECT status,claim_token,cancelled_at IS NOT NULL AS cancelled FROM public.notification_deliveries WHERE entity_id=$1', [unfinished])).rows).toEqual([{ status: 'processing', claim_token: claim, cancelled: true }])
  })

  test('epoch locking orders current writes before replacement and rejects the old generation afterward', async () => {
    const generation = await captureIntegrationGeneration('youtube', workspaceA)
    const locked = deferred<void>()
    const commit = deferred<void>()
    const writing = withActor({ userId: null, workspaceId: null, role: 'moc_worker' }, async client => {
      await assertIntegrationGeneration('youtube', workspaceA, generation, client)
      locked.resolve()
      await commit.promise
    })
    await locked.promise
    let replaced = false
    const replacing = start('youtube').then(value => { replaced = true; return value })
    try {
      for (let attempt = 0; attempt < 100; attempt += 1) {
        const waiting = await pool!.query("SELECT 1 FROM pg_stat_activity WHERE wait_event_type='Lock' AND query LIKE '%integration_oauth_lifecycles%' AND pid<>pg_backend_pid()")
        if (waiting.rowCount) break
        await new Promise(resolve => setTimeout(resolve, 10))
        if (attempt === 99) throw new Error('Replacement did not wait for the current generation write')
      }
      expect(replaced).toBe(false)
    } finally { commit.resolve() }
    await writing
    await replacing
    await expect(withActor({ userId: null, workspaceId: null, role: 'moc_worker' }, client => assertIntegrationGeneration('youtube', workspaceA, generation, client))).rejects.toThrow('connection changed')
  })
})
