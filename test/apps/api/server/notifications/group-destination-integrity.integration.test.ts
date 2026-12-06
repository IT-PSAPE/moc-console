import { randomUUID } from 'node:crypto'
import { Pool } from 'pg'
import { afterAll, afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import { withActor } from '@moc/backend/database'
import { createMembershipFixture } from '../platform/membership-integrity-fixture'
import { operations as settings } from '../../../../../apps/api/server/platform/notification-settings'
import { enqueueDelivery, processDeliveriesForEvent } from '../../../../../apps/api/server/notifications/delivery-store'
import { dispatchEvent } from '../../../../../apps/api/server/notifications/dispatch'
import { deleteEntityOriginals, publishEntityFollowUp } from '../../../../../apps/api/server/notifications/follow-ups'

const databaseUrl = process.env.MOC_TEST_DATABASE_URL
const host = databaseUrl ? new URL(databaseUrl).hostname : ''
const local = ['127.0.0.1', 'localhost', '[::1]'].includes(host)
const suite = databaseUrl && local ? describe : describe.skip
const pool = databaseUrl && local ? new Pool({ connectionString: databaseUrl }) : null
if (databaseUrl && local) process.env.DATABASE_URL = databaseUrl
let workspace: string, actor: string
const calls: Array<{ method: string; body: Record<string, unknown> }> = []
type Destination = { chatId: string; routeId: string; threadId: number | null }

async function mutation(name: string, input: Record<string, unknown>): Promise<unknown> {
  return withActor({ userId: actor, workspaceId: workspace, role: 'moc_app' }, db => settings[name].run({ userId: actor, workspaceId: workspace, db }, input))
}
async function destination(threadId: number | null = null): Promise<Destination> {
  const chatId = `-100${BigInt(`0x${randomUUID().replaceAll('-', '').slice(0, 12)}`)}`
  await pool!.query("INSERT INTO public.telegram_groups(chat_id,title,type,workspace_id,active) VALUES($1,'Fixture','supergroup',$2,true)", [chatId, workspace])
  if (threadId !== null) await pool!.query("INSERT INTO public.telegram_group_topics(group_chat_id,thread_id,name) VALUES($1,$2,'Fixture topic')", [chatId, threadId])
  const route = await mutation('createRoute', { eventType: 'request.created', groupChatId: chatId, threadId }) as { id: string }
  return { chatId, routeId: route.id, threadId }
}
async function enqueue(target: Destination, routeId: string | null = target.routeId): Promise<string> {
  const eventKey = `destination:${randomUUID()}`
  await enqueueDelivery({ workspaceId: workspace, eventKey, eventType: 'request.created', scope: 'group', routeId, chatId: target.chatId, threadId: target.threadId, text: 'Private pending announcement', payload: {} })
  return eventKey
}
async function requestEntity(): Promise<string> {
  const id = randomUUID()
  await pool!.query(`INSERT INTO public.requests(id,workspace_id,title,category,requested_by,due_date,tracking_code,who,what,when_text,where_text,why,how)
    VALUES($1,$2,'Private request',(SELECT key FROM public.request_categories WHERE workspace_id=$2 LIMIT 1),'Requester',now()+interval '1 day',$3,'','','','','','')`, [id, workspace, `REQ-${id}`.toUpperCase()])
  return id
}
async function makeDue(eventKey: string): Promise<void> {
  await pool!.query('UPDATE public.notification_deliveries SET next_attempt_at=now() WHERE event_key=$1', [eventKey])
}
async function row(eventKey: string): Promise<Record<string, unknown>> {
  return (await pool!.query('SELECT status,attempt_count,cancelled_at,cleanup_pending,telegram_deleted_at,telegram_message_id FROM public.notification_deliveries WHERE event_key=$1', [eventKey])).rows[0]
}
function provider(response: Record<string, unknown> = { ok: true, result: { message_id: 501 } }): void {
  vi.stubGlobal('fetch', async (url: string, init: RequestInit) => {
    calls.push({ method: url.split('/').at(-1)!, body: JSON.parse(String(init.body)) as Record<string, unknown> })
    return Response.json(response)
  })
}

suite('queued ordinary Telegram destinations in PostgreSQL', () => {
  beforeEach(async () => {
    const fixture = await createMembershipFixture(pool!, 1)
    workspace = fixture.workspaceId
    actor = fixture.users[0]
    calls.length = 0
    vi.stubEnv('TELEGRAM_BOT_TOKEN', 'controlled-provider')
    vi.stubEnv('CONSOLE_BASE_URL', 'https://console.example.test')
    provider()
  })
  afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs() })
  afterAll(async () => { await pool?.end() })

  test.each([429, 503])('admin disabling a group cancels a prior %s retry permanently', async status => {
    const target = await destination(), key = await enqueue(target)
    provider({ ok: false, error_code: status, description: 'Try later', parameters: { retry_after: 600 } })
    expect(await processDeliveriesForEvent(key)).toMatchObject({ failed: 1, pendingRetry: 1 })
    await mutation('setTelegramGroupActive', { chatId: target.chatId, active: false })
    expect(await row(key)).toMatchObject({ status: 'failed', attempt_count: 1, cancelled_at: expect.any(Date) })
    calls.length = 0
    provider()
    await makeDue(key)
    expect(await processDeliveriesForEvent(key)).toMatchObject({ attempted: 0, sent: 0 })
    await mutation('setTelegramGroupActive', { chatId: target.chatId, active: true })
    expect(await processDeliveriesForEvent(key)).toMatchObject({ attempted: 0, sent: 0 })
    expect(calls).toHaveLength(0)
  })

  test.each(['closed-topic', 'deleted-topic', 'removed-group', 'moved-group', 'deleted-group'] as const)('cancels queued work for %s without sending private content', async change => {
    const target = await destination(42), key = await enqueue(target)
    if (change === 'closed-topic') await pool!.query('UPDATE public.telegram_group_topics SET closed=true WHERE group_chat_id=$1', [target.chatId])
    if (change === 'deleted-topic') await pool!.query('DELETE FROM public.telegram_group_topics WHERE group_chat_id=$1', [target.chatId])
    if (change === 'removed-group') await pool!.query('UPDATE public.telegram_groups SET removed_at=now() WHERE chat_id=$1', [target.chatId])
    if (change === 'moved-group') {
      const other = await createMembershipFixture(pool!, 1)
      await pool!.query('UPDATE public.telegram_groups SET workspace_id=$2 WHERE chat_id=$1', [target.chatId, other.workspaceId])
    }
    if (change === 'deleted-group') await pool!.query('DELETE FROM public.telegram_groups WHERE chat_id=$1', [target.chatId])
    expect(await row(key)).toMatchObject({ status: 'failed', cancelled_at: expect.any(Date) })
    expect(await processDeliveriesForEvent(key)).toMatchObject({ attempted: 0, sent: 0 })
    expect(calls).toHaveLength(0)
  })

  test.each(['disabled-route', 'deleted-route', 'moved-route'] as const)('cancels a stored route snapshot after %s', async change => {
    const target = await destination(), key = await enqueue(target)
    if (change === 'disabled-route') await mutation('setRouteEnabled', { id: target.routeId, enabled: false })
    if (change === 'deleted-route') await mutation('deleteRoute', { id: target.routeId })
    if (change === 'moved-route') {
      const other = await destination()
      await mutation('deleteRoute', { id: other.routeId })
      await pool!.query('UPDATE public.notification_routes SET group_chat_id=$2 WHERE id=$1', [target.routeId, other.chatId])
    }
    expect(await row(key)).toMatchObject({ status: 'failed', cancelled_at: expect.any(Date) })
    expect(await processDeliveriesForEvent(key)).toMatchObject({ attempted: 0, sent: 0 })
    expect(calls).toHaveLength(0)
  })

  test('the send-time check rejects an override queued after its group was disabled', async () => {
    const target = await destination()
    await mutation('setTelegramGroupActive', { chatId: target.chatId, active: false })
    const key = await enqueue(target, null)
    expect(await processDeliveriesForEvent(key)).toMatchObject({ attempted: 1, sent: 0 })
    expect(await row(key)).toMatchObject({ status: 'failed', cancelled_at: expect.any(Date) })
    expect(calls).toHaveLength(0)
  })

  test('active route and override sends retain provider backoff and idempotent progress', async () => {
    const target = await destination(73), key = await enqueue(target)
    provider({ ok: false, error_code: 429, description: 'Try later', parameters: { retry_after: 600 } })
    expect(await processDeliveriesForEvent(key)).toMatchObject({ pendingRetry: 1 })
    expect(await processDeliveriesForEvent(key)).toMatchObject({ attempted: 0 })
    await makeDue(key)
    provider()
    expect(await processDeliveriesForEvent(key)).toMatchObject({ sent: 1 })
    expect(await processDeliveriesForEvent(key)).toMatchObject({ attempted: 0 })
    expect(calls.filter(call => call.method === 'sendRichMessage')).toHaveLength(2)
    const override = await enqueue(target, null)
    expect(await processDeliveriesForEvent(override)).toMatchObject({ sent: 1 })
    expect(calls.at(-1)?.body.message_thread_id).toBe(73)
  })

  test.each(['disabled-group', 'deleted-group', 'deleted-route', 'moved-route', 'closed-topic'] as const)('late accepted send after %s retains durable cleanup through a failed deletion', async change => {
    const target = await destination(42), key = await enqueue(target)
    const started = Promise.withResolvers<void>(), accepted = Promise.withResolvers<Response>()
    vi.stubGlobal('fetch', async () => { started.resolve(); return accepted.promise })
    const sending = processDeliveriesForEvent(key)
    await started.promise
    if (change === 'disabled-group') await mutation('setTelegramGroupActive', { chatId: target.chatId, active: false })
    if (change === 'deleted-group') await pool!.query('DELETE FROM public.telegram_groups WHERE chat_id=$1', [target.chatId])
    if (change === 'deleted-route') await mutation('deleteRoute', { id: target.routeId })
    if (change === 'moved-route') {
      const other = await destination()
      await mutation('deleteRoute', { id: other.routeId })
      await pool!.query('UPDATE public.notification_routes SET group_chat_id=$2,thread_id=NULL WHERE id=$1', [target.routeId, other.chatId])
    }
    if (change === 'closed-topic') await pool!.query('UPDATE public.telegram_group_topics SET closed=true WHERE group_chat_id=$1', [target.chatId])
    provider({ ok: false, error_code: 429, description: 'Cleanup throttled', parameters: { retry_after: 600 } })
    accepted.resolve(Response.json({ ok: true, result: { message_id: 808 } }))
    expect(await sending).toMatchObject({ sent: 0 })
    expect(await row(key)).toMatchObject({ status: 'sent', telegram_message_id: '808', cleanup_pending: true, telegram_deleted_at: null })
    await makeDue(key)
    provider()
    await processDeliveriesForEvent(key)
    expect(await row(key)).toMatchObject({ cleanup_pending: false, telegram_deleted_at: expect.any(Date) })
    expect(calls.at(-1)?.method).toBe('deleteMessage')
  })

  test('a retired accepted send without a message ID is quarantined without an unsafe retry or cleanup call', async () => {
    const target = await destination(), key = await enqueue(target)
    const started = Promise.withResolvers<void>(), accepted = Promise.withResolvers<Response>()
    vi.stubGlobal('fetch', async () => { started.resolve(); return accepted.promise })
    const sending = processDeliveriesForEvent(key)
    await started.promise
    await mutation('setTelegramGroupActive', { chatId: target.chatId, active: false })
    accepted.resolve(Response.json({ ok: true, result: {} }))
    expect(await sending).toMatchObject({ sent: 0, pendingRetry: 0 })
    expect(await row(key)).toMatchObject({ status: 'failed', telegram_message_id: null, cleanup_pending: false })
    provider()
    await makeDue(key)
    expect(await processDeliveriesForEvent(key)).toMatchObject({ attempted: 0 })
    expect(calls).toHaveLength(0)
  })

  test('dispatch resolution excludes configured and override destinations whose topic closed', async () => {
    const target = await destination(42)
    await pool!.query('UPDATE public.telegram_group_topics SET closed=true WHERE group_chat_id=$1', [target.chatId])
    expect(await dispatchEvent(workspace, 'request.created', { title: 'Private title', linkUrl: '' }, { eventKey: `closed:${randomUUID()}` }))
      .toMatchObject({ attempted: 0 })
    expect(await dispatchEvent(workspace, 'request.created', { title: 'Private title', linkUrl: '' }, { eventKey: `override:${randomUUID()}`, destinations: [{ groupChatId: target.chatId, threadId: 42 }] }))
      .toMatchObject({ attempted: 0 })
    expect(calls).toHaveLength(0)
  })

  test('retired groups receive no follow-up content while deletion repair remains available', async () => {
    const target = await destination(), entity = await requestEntity(), eventKey = `original:${randomUUID()}`
    await enqueueDelivery({ workspaceId: workspace, eventKey, eventType: 'request.created', scope: 'group', routeId: target.routeId, chatId: target.chatId, text: 'Original private title', payload: {}, entityType: 'request', entityId: entity })
    await pool!.query("UPDATE public.notification_deliveries SET status='sent',telegram_message_id=444 WHERE event_key=$1", [eventKey])
    await mutation('setTelegramGroupActive', { chatId: target.chatId, active: false })
    await publishEntityFollowUp({ entityType: 'request', entityId: entity, eventKey: `follow:${entity}`, note: 'Private update', loud: true })
    expect(calls).toHaveLength(0)
    await deleteEntityOriginals({ entityType: 'request', entityId: entity, eventKey: `delete:${entity}` })
    expect(calls.map(call => call.method)).toEqual(['deleteMessage'])
    expect(await row(eventKey)).toMatchObject({ telegram_deleted_at: expect.any(Date) })
  })

  test('an accepted in-flight follow-up edit is cleaned up after its destination retires', async () => {
    const target = await destination(), entity = await requestEntity(), eventKey = `editing:${randomUUID()}`
    await enqueueDelivery({ workspaceId: workspace, eventKey, eventType: 'request.created', scope: 'group', routeId: target.routeId, chatId: target.chatId, text: 'Original title', payload: {}, entityType: 'request', entityId: entity })
    await pool!.query("UPDATE public.notification_deliveries SET status='sent',telegram_message_id=777 WHERE event_key=$1", [eventKey])
    const started = Promise.withResolvers<void>(), edited = Promise.withResolvers<Response>()
    vi.stubGlobal('fetch', async (url: string, init: RequestInit) => {
      calls.push({ method: url.split('/').at(-1)!, body: JSON.parse(String(init.body)) as Record<string, unknown> })
      started.resolve()
      return edited.promise
    })
    const editing = publishEntityFollowUp({ entityType: 'request', entityId: entity, eventKey: `follow:${entity}`, note: 'Private update', loud: true })
    await started.promise
    await mutation('setTelegramGroupActive', { chatId: target.chatId, active: false })
    edited.resolve(Response.json({ ok: true, result: true }))
    await editing
    expect(calls.map(call => call.method)).toEqual(['editMessageText'])
    expect(await row(eventKey)).toMatchObject({ cleanup_pending: true, cancelled_at: expect.any(Date), telegram_message_id: '777' })
    provider()
    await processDeliveriesForEvent(eventKey)
    expect(calls.at(-1)?.method).toBe('deleteMessage')
    expect(await row(eventKey)).toMatchObject({ cleanup_pending: false, telegram_deleted_at: expect.any(Date) })
  })

  test('deleting a route retains original provenance and blocks future follow-up content', async () => {
    const target = await destination(), entity = randomUUID(), key = await enqueue(target)
    await pool!.query("UPDATE public.notification_deliveries SET status='sent',entity_type='request',entity_id=$2,telegram_message_id=555 WHERE event_key=$1", [key, entity])
    await mutation('deleteRoute', { id: target.routeId })
    expect((await pool!.query('SELECT route_id FROM public.notification_deliveries WHERE event_key=$1', [key])).rows[0].route_id).toBe(target.routeId)
    await publishEntityFollowUp({ entityType: 'request', entityId: entity, eventKey: `changed:${entity}`, note: 'Private new content', loud: true })
    expect(calls).toHaveLength(0)
  })

  test('a legitimate safe-integer topic keeps its exact value at the provider boundary', async () => {
    const target = await destination(Number.MAX_SAFE_INTEGER), key = await enqueue(target)
    expect(await processDeliveriesForEvent(key)).toMatchObject({ sent: 1 })
    expect(calls.at(-1)?.body.message_thread_id).toBe(Number.MAX_SAFE_INTEGER)
  })

  test.each(['0', '-7', '9007199254740993', '9223372036854775807'])('malformed legacy topic %s fails only that job and the next destination still sends', async invalid => {
    const malformed = await destination(), valid = await destination(), key = await enqueue(malformed)
    await pool!.query('UPDATE public.notification_deliveries SET thread_id=$2::bigint WHERE event_key=$1', [key, invalid])
    await enqueueDelivery({ workspaceId: workspace, eventKey: key, eventType: 'request.created', scope: 'group', routeId: valid.routeId, chatId: valid.chatId, text: 'Valid destination', payload: {} })
    expect(await processDeliveriesForEvent(key)).toMatchObject({ attempted: 2, failed: 1, sent: 1, pendingRetry: 0 })
    const failed = (await pool!.query('SELECT status,last_error FROM public.notification_deliveries WHERE event_key=$1 AND chat_id=$2', [key, malformed.chatId])).rows[0]
    expect(failed).toMatchObject({ status: 'failed', last_error: 'Invalid Telegram topic identifier' })
    expect(calls.map(call => call.body.chat_id)).toEqual([valid.chatId])
  })

  test('ordinary destination retirement leaves scheduled operations to the scheduled delivery policy', async () => {
    const target = await destination(), schedule = randomUUID(), occurrence = randomUUID()
    await pool!.query("INSERT INTO public.scheduled_message_schedules(id,workspace_id,group_chat_id,starts_on,frequency,body,message_type) VALUES($1,$2,$3,current_date,'once','Scheduled fixture','announcement')", [schedule, workspace, target.chatId])
    await pool!.query("INSERT INTO public.scheduled_message_occurrences(id,workspace_id,schedule_id,occurrence_on,send_on,body,message_type) VALUES($1,$2,$3,current_date,now(),'Scheduled fixture','announcement')", [occurrence, workspace, schedule])
    await pool!.query("SELECT moc_private.queue_scheduled_message($1,'send')", [occurrence])
    const [job] = (await pool!.query('SELECT event_key FROM public.notification_deliveries WHERE scheduled_occurrence_id=$1', [occurrence])).rows
    await mutation('setTelegramGroupActive', { chatId: target.chatId, active: false })
    expect(await row(job.event_key)).toMatchObject({ status: 'pending', cancelled_at: null })
    expect(calls).toHaveLength(0)
  })

})
