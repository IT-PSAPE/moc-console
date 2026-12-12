import { describe, expect, test, vi } from 'vitest'
import type { PoolClient } from 'pg'
import { createSessionResolver, requireAuthenticatedUser } from '../../../../../apps/api/server/auth-guard'
import { createPlatformHandler, type PlatformDependencies } from '../../../../../apps/api/server/platform/handler'
import type { PlatformOperation } from '../../../../../apps/api/server/platform/context'

function response() {
  const result = { code: 0, body: null as unknown, headers: {} as Record<string, string | string[]> }
  const sink = {
    status(code: number) { result.code = code; return sink },
    json(body: unknown) { result.body = body },
    setHeader(name: string, value: string | string[]) { result.headers[name] = value },
  }
  return { result, sink }
}

function dependencies(allowed = true): { dependencies: PlatformDependencies; calls: string[] } {
  const calls: string[] = []
  return { calls, dependencies: {
    isAllowedOrigin: (origin) => origin === 'https://console.moc.test',
    authenticate: async () => { calls.push('authenticate'); return { userId: '550e8400-e29b-41d4-a716-446655440000', email: null } },
    authorize: async () => { calls.push('authorize'); if (!allowed) throw Object.assign(new Error('Denied'), {status: 403}) },
    withActor: async (actor, work) => { calls.push(actor.role); return work({} as PoolClient) },
  } }
}
const workspaceId = '550e8400-e29b-41d4-a716-446655440001'
const headers = { origin:'https://console.moc.test', 'x-moc-workspace':workspaceId }

describe('MoC platform boundary', () => {
  test.each([
    { upstream: 503, platform: 503, code: 'auth_unavailable' },
    { upstream: 401, platform: 401, code: 'unauthenticated' },
    { upstream: 200, platform: 401, code: 'unauthenticated' },
  ])('maps a session lookup with HTTP $upstream to HTTP $platform ($code)', async ({ upstream, platform, code }) => {
    const { dependencies: deps, calls } = dependencies()
    const { result, sink } = response()
    const resolveSession = createSessionResolver({
      canonicalOrigin: headers.origin, trustedOrigins: [headers.origin],
      dispatch: async () => Response.json(null, { status: upstream }),
    })
    deps.authenticate = (requestHeaders) => requireAuthenticatedUser(requestHeaders, resolveSession)
    const run = vi.fn()
    const log = vi.spyOn(console, 'error').mockImplementation(() => undefined)
    try {
      const handle = createPlatformHandler({ equipment: { list: { permission: 'can_read', run } } }, deps)
      await handle({ method: 'POST', query: { capability: 'equipment' }, headers: { ...headers, cookie: 'session=fixture' }, body: { operation: 'list' } }, sink)
      expect(result.code).toBe(platform)
      expect(result.body).toMatchObject({ error: { code } })
      expect(calls).toEqual([])
      expect(run).not.toHaveBeenCalled()
    } finally {
      log.mockRestore()
    }
  })

  test('rejects unknown capabilities and operations without invoking storage', async () => {
    const { dependencies: deps, calls } = dependencies(); const {result,sink}=response()
    await createPlatformHandler({requests:{}},deps)({method:'POST',query:{capability:'requests'},headers,body:{operation:'executeSql',input:{}}},sink)
    expect(result.code).toBe(404); expect(calls).toEqual([])
  })
  test('does not run a mutation when workspace authorization fails', async () => {
    const { dependencies: deps, calls } = dependencies(false); const {result,sink}=response(); let invoked=false
    const operation: PlatformOperation={permission:'can_update',async run(){invoked=true;return null}}
    await createPlatformHandler({requests:{save:operation}},deps)({method:'POST',query:{capability:'requests'},headers,body:{operation:'save',input:{}}},sink)
    expect(result.code).toBe(403); expect(invoked).toBe(false); expect(calls).toEqual(['authenticate','authorize'])
  })
  test('uses a verified actor and workspace in an application transaction', async () => {
    const {dependencies:deps,calls}=dependencies();const {result,sink}=response()
    const operation:PlatformOperation={permission:'can_read',async run(context){return {actor:context.userId,workspace:context.workspaceId}}}
    await createPlatformHandler({requests:{list:operation}},deps)({method:'POST',query:{capability:'requests'},headers,body:{operation:'list',input:{}}},sink)
    expect(result.code).toBe(200); expect(result.body).toEqual({actor:'550e8400-e29b-41d4-a716-446655440000',workspace:workspaceId});expect(calls).toEqual(['authenticate','authorize','moc_app'])
  })
  test('scopes an optional checklist activity session to supported mutations and strips it before parsing', async () => {
    const { dependencies: deps } = dependencies(); const { result, sink } = response()
    const calls: Array<{ sql: string; values?: readonly unknown[] }> = []
    const run = vi.fn(async (_context, input) => input)
    deps.withActor = async (_actor, work) => work({ query: async (sql: string, values?: readonly unknown[]) => { calls.push({ sql, values }); return { rows: [] } } } as unknown as PoolClient)
    const session = '550e8400-e29b-41d4-a716-446655440010'
    await createPlatformHandler({ checklists: { save: { permission: 'can_update', run } } }, deps)({ method: 'POST', query: { capability: 'checklists' }, headers, body: { operation: 'save', input: { name: 'Event', activitySessionId: session } } }, sink)
    expect(result.code).toBe(200)
    expect(calls).toEqual([{ sql: "SELECT set_config('moc.activity_session_id',$1,true)", values: [session] }])
    expect(run).toHaveBeenCalledWith(expect.anything(), { name: 'Event' })
  })
  test('rejects malformed checklist session ids during command parsing', async () => {
    const { dependencies: deps, calls } = dependencies(); const { result, sink } = response()
    await createPlatformHandler({ checklists: { save: { permission: 'can_update', run: vi.fn() } } }, deps)({ method: 'POST', query: { capability: 'checklists' }, headers, body: { operation: 'save', input: { activitySessionId: 'invalid' } } }, sink)
    expect(result.code).toBe(400)
    expect(calls).toEqual([])
  })
  test('rejects foreign origins before reading sessions or executing an operation', async () => {
    const {dependencies:deps,calls}=dependencies();const {result,sink}=response()
    await createPlatformHandler({},deps)({method:'POST',headers:{origin:'https://attacker.test'},body:{operation:'list',input:{}}},sink)
    expect(result.code).toBe(403);expect(calls).toEqual([])
  })
  test('logs private failure diagnostics without exposing them in the API response', async () => {
    const { dependencies: deps } = dependencies(); const { result, sink } = response()
    const log = vi.spyOn(console, 'error').mockImplementation(() => undefined)
    const operation: PlatformOperation = { permission: 'can_read', async run() { throw Object.assign(new Error('connect ETIMEDOUT postgresql://user:secret@db.example/app password=secret'), { code: 'ETIMEDOUT' }) } }
    try {
      await createPlatformHandler({ requests: { list: operation } }, deps)({ method: 'POST', query: { capability: 'requests' }, headers, body: { operation: 'list', input: {} } }, sink)
      expect(result.code).toBe(500)
      expect(result.body).toMatchObject({ error: { code: 'unavailable', message: 'Operation unavailable' } })
      const logged = String(log.mock.calls[0][0])
      expect(logged).toContain('ETIMEDOUT')
      expect(logged).toContain('connection_timeout')
      expect(logged).toContain('"capability":"requests"')
      expect(logged).toContain('"operation":"list"')
      expect(logged).not.toContain('secret')
    } finally {
      log.mockRestore()
    }
  })
  test('afterCommit runs after commit and release, without a released transaction client', async () => {
    const { dependencies: deps } = dependencies(); const { result, sink } = response()
    const order: string[] = []; let held = 0
    deps.withActor = async (_actor, work) => {
      expect(held).toBe(0); held++; order.push('begin')
      try { const value = await work({} as PoolClient); order.push('commit'); return value }
      catch (error) { order.push('rollback'); throw error }
      finally { held--; order.push('release') }
    }
    const operation: PlatformOperation = {
      permission: 'can_manage_roles', async run() { order.push('run'); return { durable: 'pending' } },
      async afterCommit(context, value) {
        expect(held).toBe(0); expect(context).toEqual({ userId: '550e8400-e29b-41d4-a716-446655440000', workspaceId })
        expect(value).toEqual({ durable: 'pending' }); order.push('afterCommit')
        await deps.withActor({ userId: context.userId, workspaceId, role: 'moc_app' }, async () => undefined)
        return { status: 'sent' }
      },
    }
    await createPlatformHandler({ requests: { resume: operation } }, deps)({ method: 'POST', query: { capability: 'requests' }, headers, body: { operation: 'resume', input: {} } }, sink)
    expect(result).toMatchObject({ code: 200, body: { status: 'sent' } })
    expect(order).toEqual(['begin', 'run', 'commit', 'release', 'afterCommit', 'begin', 'commit', 'release'])
  })
  test('a rolled-back transaction never invokes afterCommit', async () => {
    const { dependencies: deps } = dependencies(); const { result, sink } = response()
    const afterCommit = vi.fn(); const log = vi.spyOn(console, 'error').mockImplementation(() => undefined)
    const order: string[] = []
    deps.withActor = async (_actor, work) => {
      try { return await work({} as PoolClient) }
      catch (error) { order.push('rollback'); throw error }
      finally { order.push('release') }
    }
    try {
      const operation: PlatformOperation = { permission: 'can_manage_roles', async run() { throw new Error('database write failed') }, afterCommit }
      await createPlatformHandler({ requests: { resume: operation } }, deps)({ method: 'POST', query: { capability: 'requests' }, headers, body: { operation: 'resume', input: {} } }, sink)
      expect(result.code).toBe(500); expect(afterCommit).not.toHaveBeenCalled(); expect(order).toEqual(['rollback', 'release'])
    } finally { log.mockRestore() }
  })
  test('an afterCommit failure cannot roll back the completed transaction', async () => {
    const { dependencies: deps } = dependencies(); const { result, sink } = response()
    const log = vi.spyOn(console, 'error').mockImplementation(() => undefined); const order: string[] = []
    deps.withActor = async (_actor, work) => { const value = await work({} as PoolClient); order.push('commit', 'release'); return value }
    try {
      const operation: PlatformOperation = { permission: 'can_manage_roles', async run() { return 'durable' }, async afterCommit() { order.push('afterCommit'); throw new Error('post-commit unavailable') } }
      await createPlatformHandler({ requests: { resume: operation } }, deps)({ method: 'POST', query: { capability: 'requests' }, headers, body: { operation: 'resume', input: {} } }, sink)
      expect(result.code).toBe(500); expect(order).toEqual(['commit', 'release', 'afterCommit'])
    } finally { log.mockRestore() }
  })

})
