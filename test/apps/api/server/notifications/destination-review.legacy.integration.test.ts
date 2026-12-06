import { randomUUID } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import { Pool } from 'pg'
import { afterAll, afterEach, beforeAll, expect, describe, test, vi } from 'vitest'
import { withActor } from '@moc/backend/database'
import { createMembershipFixture } from '../platform/membership-integrity-fixture'
import { createPlatformHandler } from '../../../../../apps/api/server/platform/handler'
import { operations } from '../../../../../apps/api/server/platform/notification-settings'
import { requireWorkspacePermission } from '../../../../../apps/api/server/workspace-access'
import { processDeliveriesForEvent } from '../../../../../apps/api/server/notifications/delivery-store'
import { resumeReviewedEventDestinations } from '../../../../../apps/api/server/notifications/destination-review'
import type { NotificationDestinationReviewPage } from '../../../../../packages/sdk/src/notification-settings'

// A separate disposable local database is required: this recreates the OLD FK
// and disables only the migration's triggers before inserting pre-upgrade data.
const url = process.env.MOC_NOTIFICATION_LEGACY_TEST_DATABASE_URL
const enabled = url && ['localhost', '127.0.0.1', '[::1]'].includes(new URL(url).hostname)
const suite = enabled ? describe : describe.skip
const pool = enabled ? new Pool({ connectionString: url }) : null
if (enabled) process.env.DATABASE_URL = url
let workspace: string, actor: string, otherActor: string, chat: string, topic: number
const ids = new Map<string, string>()
const calls: Array<Record<string, unknown>> = []
let providerResponse: Record<string, unknown> = { ok: true, result: { message_id: 710 } }

async function api(operation: string, input: unknown = {}, userId = actor, workspaceId = workspace): Promise<{ code: number; body: unknown }> {
  const result = { code: 0, body: null as unknown }
  const sink = { status(code: number) { result.code = code; return sink }, json(body: unknown) { result.body = body }, setHeader() {} }
  const handler = createPlatformHandler({ notificationSettings: operations }, {
    isAllowedOrigin: () => true, authenticate: async () => ({ userId, email: null }),
    authorize: requireWorkspacePermission, withActor,
  })
  await handler({ method: 'POST', headers: { 'x-moc-workspace': workspaceId }, query: { capability: 'notificationSettings' }, body: { operation, input } }, sink)
  return result
}
async function record(name: string): Promise<Record<string, unknown>> {
  return (await pool!.query('SELECT * FROM public.notification_deliveries WHERE id=$1', [ids.get(name)])).rows[0]
}
async function resume(name: string, destination = { groupChatId: chat, threadId: topic }): Promise<{ code: number; body: unknown }> {
  return api('resumeDestinationReview', { deliveryId: ids.get(name), ...destination })
}

suite('legacy notification destination review with actual old SET NULL FK', () => {
  beforeAll(async () => {
    const fixture = await createMembershipFixture(pool!, 2)
    workspace = fixture.workspaceId; [actor, otherActor] = fixture.users
    await pool!.query("UPDATE public.workspace_users SET role_id=(SELECT id FROM public.roles WHERE name='viewer') WHERE workspace_id=$1 AND user_id=$2", [workspace, otherActor])
    chat = `-100${BigInt(`0x${randomUUID().replaceAll('-', '').slice(0, 12)}`)}`; topic = 73
    await pool!.query("INSERT INTO public.telegram_groups(chat_id,title,type,workspace_id,active,is_forum) VALUES($1,'Legacy group','supergroup',$2,true,true)", [chat, workspace])
    await pool!.query("INSERT INTO public.telegram_group_topics(group_chat_id,thread_id,name) VALUES($1,$2,'Open topic')", [chat, topic])
    await pool!.query(`DROP TRIGGER IF EXISTS retire_notification_group ON public.telegram_groups;
      DROP TRIGGER IF EXISTS retire_notification_topic ON public.telegram_group_topics;
      DROP TRIGGER IF EXISTS retire_notification_route ON public.notification_routes;
      DROP TRIGGER IF EXISTS delete_notification_route ON public.notification_routes;
      DROP TRIGGER IF EXISTS capture_notification_destination_origin ON public.notification_deliveries;
      DROP TRIGGER IF EXISTS preserve_notification_destination_review ON public.notification_deliveries;
      ALTER TABLE public.notification_deliveries ALTER COLUMN destination_origin DROP NOT NULL;
      ALTER TABLE public.notification_deliveries DROP CONSTRAINT IF EXISTS notification_deliveries_route_id_fkey;
      ALTER TABLE public.notification_deliveries ADD CONSTRAINT notification_deliveries_route_id_fkey FOREIGN KEY(route_id) REFERENCES public.notification_routes(id) ON DELETE SET NULL NOT VALID;`)
    const route = randomUUID()
    await pool!.query("INSERT INTO public.notification_routes(id,workspace_id,event_type,group_chat_id,thread_id) VALUES($1,$2,'stream.created',$3,$4)", [route, workspace, chat, topic])
    for (const name of ['retired-route', 'legitimate-override', 'backoff', 'unknown-processing', 'unknown-sent', 'cleanup', 'already-sent', 'deleted-entity', 'explicit-creation', ...Array.from({ length: 46 }, (_, index) => `page-${index}`)]) {
      const entityId = randomUUID(), id = randomUUID(); ids.set(name, id)
      await pool!.query("INSERT INTO public.streams(id,workspace_id,youtube_broadcast_id,youtube_stream_id,title,created_by) VALUES($1,$2,$3,$4,'Legacy stream',$5)", [entityId, workspace, `b-${entityId}`, `s-${entityId}`, actor])
      const status = name === 'unknown-processing' ? 'processing' : ['unknown-sent', 'already-sent', 'cleanup'].includes(name) ? 'sent' : 'pending'
      await pool!.query(`INSERT INTO public.notification_deliveries(id,workspace_id,event_key,event_type,scope,route_id,destination_key,chat_id,thread_id,text,payload,entity_type,entity_id,status,attempt_count,next_attempt_at,telegram_message_id,cleanup_pending)
        VALUES($1,$2,$3,'stream.created','group',$4,$5,$6,$7,'Legacy private payload',$8::jsonb,'stream',$9,$10,2,now(),$11,$12)`,
      [id, workspace, `stream.created:${entityId}`, name === 'retired-route' ? route : null, `group:${chat}:${topic}`, chat, topic, JSON.stringify({ title: `Title ${name}`, secret: 'never expose raw payload' }), entityId, status, ['already-sent', 'cleanup'].includes(name) ? 600 : null, name === 'cleanup'])
    }
    await pool!.query('DELETE FROM public.notification_routes WHERE id=$1', [route])
    expect((await record('retired-route')).route_id).toBeNull()
    expect((await record('retired-route')).status).toBe('pending')
    expect((await record('legitimate-override')).destination_origin).toBeNull()
    const migration = await readFile(new URL('../../../../../neon/database/notification-destination-integrity.sql', import.meta.url), 'utf8')
    await pool!.query(migration)
    await pool!.query(migration) // Rehearse repeat application against held data.
    await pool!.query('DELETE FROM public.streams WHERE id=$1', [(await record('deleted-entity')).entity_id])
  })
  afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); calls.length = 0 })
  afterAll(async () => { await pool?.end() })

  function controlledProvider(): void {
    vi.stubEnv('TELEGRAM_BOT_TOKEN', 'controlled-review-provider')
    vi.stubGlobal('fetch', async (url: string, init: RequestInit) => {
      calls.push({ ...JSON.parse(String(init.body)) as Record<string, unknown>, method: new URL(url).pathname.split('/').at(-1) })
      return Response.json(providerResponse)
    })
  }

  test('both lost-route and legitimate override remain retained and reviewable, without an automatic retry', async () => {
    controlledProvider()
    for (const name of ['retired-route', 'legitimate-override']) {
      const row = await record(name)
      expect(row).toMatchObject({ destination_origin: 'legacy_unknown', status: 'failed', attempt_count: 2, payload: { secret: 'never expose raw payload' }, destination_review_previous_status: 'pending' })
      expect(await processDeliveriesForEvent(String(row.event_key))).toMatchObject({ attempted: 0 })
    }
    expect(calls).toEqual([expect.objectContaining({ method: 'deleteMessage', message_id: 600 })])
    expect(await record('cleanup')).toMatchObject({ cleanup_pending: false, telegram_deleted_at: expect.any(Date) })
    const first = await api('destinationReviews'); expect(first.code).toBe(200)
    const page = first.body as NotificationDestinationReviewPage
    expect(page.items).toHaveLength(50); expect(page.nextCursor).toBeTypeOf('string')
    const second = (await api('destinationReviews', { cursor: page.nextCursor })).body as NotificationDestinationReviewPage
    expect(second.items).toHaveLength(4); expect(second.nextCursor).toBeNull() // cleanup receipt uses its existing repair path.
    const items = [...page.items, ...second.items]
    expect(new Set(items.map(item => item.id)).size).toBe(54)
    expect(items.find(item => item.id === ids.get('legitimate-override'))).toMatchObject({ title: 'Title legitimate-override', canResume: true, alreadySent: false })
    expect(JSON.stringify(items)).not.toContain('never expose raw payload')
    expect(items.find(item => item.id === ids.get('deleted-entity'))).toMatchObject({ canResume: false, blockedReason: 'This item no longer exists.' })
  })

  test('explicit manager resolution resumes the SAME legitimate override after commit; replay never reposts it', async () => {
    controlledProvider(); providerResponse = { ok: true, result: { message_id: 710 } }
    const before = await record('legitimate-override')
    expect(await resume('legitimate-override')).toMatchObject({ code: 200, body: { id: before.id, status: 'sent' } })
    const after = await record('legitimate-override')
    expect(after).toMatchObject({ id: before.id, destination_origin: 'explicit', destination_review_reason: null, status: 'sent', attempt_count: 3, payload: before.payload, telegram_message_id: '710' })
    expect(await resume('legitimate-override')).toMatchObject({ code: 200, body: { status: 'sent' } })
    expect(calls).toHaveLength(1)
  })

  test('post-commit throttling stays durably pending and an explicit replay preserves backoff and attempts', async () => {
    controlledProvider(); providerResponse = { ok: false, error_code: 429, description: 'Try later', parameters: { retry_after: 600 } }
    expect(await resume('backoff')).toMatchObject({ code: 200, body: { status: 'pending' } })
    const retry = await record('backoff')
    expect(retry).toMatchObject({ status: 'pending', attempt_count: 3 })
    expect(await resume('backoff')).toMatchObject({ code: 200, body: { status: 'pending' } })
    const repeated = await record('backoff')
    expect(repeated.next_attempt_at).toEqual(retry.next_attempt_at); expect(repeated.claim_token).toBe(retry.claim_token)
    expect(calls).toHaveLength(1)
    await pool!.query('UPDATE public.notification_deliveries SET next_attempt_at=now() WHERE id=$1', [retry.id])
    providerResponse = { ok: true, result: { message_id: 711 } }
    expect(await processDeliveriesForEvent(String(retry.event_key))).toMatchObject({ sent: 1 })
  })

  test('unknown accepted/in-flight outcomes cannot be resumed; an existing message can be approved without another post', async () => {
    controlledProvider()
    for (const name of ['unknown-processing', 'unknown-sent']) expect(await resume(name)).toMatchObject({ code: 400, body: { error: { message: expect.stringContaining('outcome is unknown') } } })
    expect(await resume('already-sent', { groupChatId: chat, threadId: null })).toMatchObject({ code: 400 })
    expect(await resume('already-sent')).toMatchObject({ code: 200, body: { status: 'sent' } })
    expect(calls).toHaveLength(0)
  })

  test('current group/topic/entity and existing role/workspace authorization gate review resolution', async () => {
    controlledProvider()
    expect(await api('destinationReviews', {}, otherActor)).toMatchObject({ code: 403 })
    expect(await api('resumeDestinationReview', { deliveryId: ids.get('retired-route'), groupChatId: chat, threadId: topic }, otherActor)).toMatchObject({ code: 403 })
    expect(await api('destinationReviews', {}, actor, randomUUID())).toMatchObject({ code: 403 })
    const page = (await api('destinationReviews')).body as NotificationDestinationReviewPage
    const foreign = Buffer.from(JSON.stringify({ workspaceId: randomUUID(), createdAt: '2026-01-01T00:00:00.000Z', id: randomUUID() })).toString('base64url')
    expect(await api('destinationReviews', { cursor: foreign })).toMatchObject({ code: 400 })
    expect(page.items.length).toBeGreaterThan(0)
    expect(await resume('deleted-entity')).toMatchObject({ code: 400 })
    expect(await resume('retired-route', { groupChatId: chat, threadId: 0 })).toMatchObject({ code: 400 })
    await pool!.query('UPDATE public.telegram_group_topics SET closed=true WHERE group_chat_id=$1', [chat])
    expect(await resume('retired-route')).toMatchObject({ code: 400 })
    await pool!.query('UPDATE public.telegram_group_topics SET closed=false WHERE group_chat_id=$1', [chat])
    await pool!.query('UPDATE public.telegram_groups SET active=false WHERE chat_id=$1', [chat])
    expect(await resume('retired-route')).toMatchObject({ code: 400 })
    await pool!.query('UPDATE public.telegram_groups SET active=true WHERE chat_id=$1', [chat])
    expect(calls).toHaveLength(0)
  })

  test('existing authenticated explicit stream creation resolves only the matching held target', async () => {
    controlledProvider(); providerResponse = { ok: true, result: { message_id: 712 } }
    const row = await record('explicit-creation')
    await resumeReviewedEventDestinations(actor, workspace, 'stream', String(row.entity_id), [{ groupChatId: chat, threadId: null }])
    expect((await record('explicit-creation')).destination_origin).toBe('legacy_unknown')
    await resumeReviewedEventDestinations(actor, workspace, 'stream', String(row.entity_id), [{ groupChatId: chat, threadId: topic }])
    expect(await record('explicit-creation')).toMatchObject({ id: row.id, destination_origin: 'explicit', status: 'sent' })
    expect(calls).toHaveLength(1)
  })
})
