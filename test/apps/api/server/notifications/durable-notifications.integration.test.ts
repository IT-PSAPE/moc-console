import { randomUUID } from 'node:crypto'
import { Pool, type QueryResultRow } from 'pg'
import { afterAll, beforeAll, describe, expect, test, vi } from 'vitest'
import { runWithSqlFixture, setSqlFixture } from '../sql-fixture'

const { defaultFollowUpIO } = await import('../../../../../apps/api/server/notifications/follow-ups')
const { processDeliveriesForEvent } = await import('../../../../../apps/api/server/notifications/delivery-store')
const { dispatchEvent } = await import("../../../../../apps/api/server/notifications/dispatch")
const { processOutboxEvent } = await import('../../../../../apps/api/server/notifications/outbox')
const target = process.env.MOC_TEST_DATABASE_URL
const host = target ? new URL(target).hostname : ''
const suite = target && ['localhost', '127.0.0.1', '[::1]'].includes(host) ? describe : describe.skip
const pool = suite === describe ? new Pool({ connectionString: target }) : null
const workspace = randomUUID()
const groupChat = `fixture-group-${workspace}`
const user = randomUUID()
const chat = `fixture-${user}`
const calls: Array<{ method: string; body: Record<string, unknown> }> = []

async function query(sql: string, values: readonly unknown[] = []): Promise<QueryResultRow[]> {
  return (await pool!.query(sql, [...values])).rows
}
async function run<T>(work: () => Promise<T>, adapter = query): Promise<T> {
  return runWithSqlFixture(async () => {
    setSqlFixture({ queryRows: adapter, queryActor: adapter })
    return work()
  })
}
function telegram(response = { ok: true, result: { message_id: 801 } }): void {
  vi.stubGlobal('fetch', async (url: string, init: RequestInit) => {
    calls.push({ method: url.split('/').at(-1)!, body: JSON.parse(String(init.body)) as Record<string, unknown> })
    return Response.json(response)
  })
}
async function delivery(extra: { entity?: string; recipient?: boolean } = {}): Promise<string> {
  const key = `durable:${randomUUID()}`
  await query(`INSERT INTO public.notification_deliveries
    (workspace_id,event_key,event_type,scope,recipient_user_id,destination_key,chat_id,text,entity_type,entity_id,destination_origin)
    VALUES ($1,$2,'request.created',$3,$4,$5,$6,'Private fixture',$7,$8,CASE WHEN $3='group' THEN 'explicit' ELSE 'direct' END)`,
  [workspace, key, extra.recipient ? 'dm' : 'group', extra.recipient ? user : null, key, extra.recipient ? chat : groupChat, extra.entity ? 'request' : null, extra.entity ?? null])
  return key
}
async function request(): Promise<string> {
  const id = randomUUID()
  await query(`INSERT INTO public.requests(id,workspace_id,title,category,requested_by,due_date,tracking_code,who,what,when_text,where_text,why,how)
    VALUES($1,$2,'Private request',(SELECT key FROM public.request_categories WHERE workspace_id=$2 LIMIT 1),'Requester',now()+interval '1 day',$3,'','','','','','')`, [id, workspace, `REQ-${id}`.toUpperCase()])
  return id
}
async function deleteRequest(id: string): Promise<void> {
  const [row] = await query('SELECT tracking_code,updated_at::text AS version FROM public.requests WHERE id=$1', [id])
  const [deleted] = await query("SELECT public.api_delete_tracking_submission($1,'request',$2::timestamptz) AS result", [row.tracking_code, row.version])
  expect(deleted.result).toMatchObject({ entityId: id })
}

suite('durable notification correctness with PostgreSQL and controlled Telegram', () => {
  beforeAll(async () => {
    await query('INSERT INTO public.workspaces(id,name,slug) VALUES($1::uuid,$2,$3)', [workspace, `Durable ${workspace}`, workspace])
    await query("INSERT INTO public.telegram_groups(chat_id,title,type,active,workspace_id) VALUES($1,'Fixture','supergroup',true,$2)", [groupChat, workspace])
    await query('INSERT INTO moc_auth."user"(id,name,email) VALUES($1,\'Fixture\',$2)', [user, `${user}@example.test`])
    await query("INSERT INTO public.users(id,name,surname,email,telegram_chat_id) VALUES($1,'Fixture','Member',$2,$3)", [user, `${user}@example.test`, chat])
    await query("INSERT INTO public.workspace_users(workspace_id,user_id,role_id) SELECT $1,$2,id FROM public.roles WHERE name='viewer'", [workspace, user])
    vi.stubEnv('TELEGRAM_BOT_TOKEN', 'fixture-token')
    vi.stubEnv('CONSOLE_BASE_URL', 'https://console.example.test')
  })
  afterAll(async () => {
    vi.unstubAllGlobals()
    vi.unstubAllEnvs()
    await pool?.end()
  })

  test('old delivery failure cannot downgrade a reclaimed successful send', async () => {
    const key = await delivery()
    const responses: Array<ReturnType<typeof Promise.withResolvers<Response>>> = []
    const started = Promise.withResolvers<void>()
    vi.stubGlobal('fetch', async () => {
      const response = Promise.withResolvers<Response>()
      responses.push(response)
      started.resolve()
      return response.promise
    })
    const first = run(() => processDeliveriesForEvent(key))
    await started.promise
    await query("UPDATE public.notification_deliveries SET last_attempt_at=now()-interval '10 minutes' WHERE event_key=$1", [key])
    const secondStarted = Promise.withResolvers<void>()
    const second = run(() => processDeliveriesForEvent(key), async (sql, values) => {
      const rows = await query(sql, values)
      if (sql.includes("SET status='processing'")) secondStarted.resolve()
      return rows
    })
    await secondStarted.promise
    await new Promise<void>(resolve => setImmediate(resolve))
    responses[0].resolve(Response.json({ ok: false, error_code: 429, description: 'Old failure', parameters: { retry_after: 600 } }))
    expect(await first).toMatchObject({ failed: 0, pendingRetry: 0 })
    responses[1].resolve(Response.json({ ok: true, result: { message_id: 42 } }))
    expect(await second).toMatchObject({ sent: 1 })
    expect((await query('SELECT status,telegram_message_id FROM public.notification_deliveries WHERE event_key=$1', [key]))[0]).toMatchObject({ status: 'sent', telegram_message_id: '42' })
  })

  test('webhook complete and fail both reject superseded claim generations', async () => {
    const update = Date.now()
    const a = randomUUID(), b = randomUUID()
    expect((await query("SELECT public.claim_telegram_webhook_update($1,'{}',$2) AS value", [update, a]))[0].value).toBe('claimed')
    await query("UPDATE public.telegram_webhook_updates SET processing_started_at=now()-interval '10 minutes' WHERE update_id=$1", [update])
    expect((await query("SELECT public.claim_telegram_webhook_update($1,'{}',$2) AS value", [update, b]))[0].value).toBe('claimed')
    expect((await query("SELECT public.fail_telegram_webhook_update($1,'obsolete',$2) AS value", [update, a]))[0].value).toBe(false)
    expect((await query('SELECT public.complete_telegram_webhook_update($1,$2) AS value', [update, a]))[0].value).toBe(false)
    expect((await query('SELECT public.complete_telegram_webhook_update($1,$2) AS value', [update, b]))[0].value).toBe(true)
  })

  test('queued DMs revalidate unlink and current membership; future routes exclude removed members', async () => {
    calls.length = 0
    telegram()
    const unlinked = await delivery({ recipient: true })
    await query('UPDATE public.users SET telegram_chat_id=NULL WHERE id=$1', [user])
    expect(await run(() => processDeliveriesForEvent(unlinked))).toMatchObject({ sent: 0 })
    await query('UPDATE public.users SET telegram_chat_id=$2 WHERE id=$1', [user, chat])
    const removed = await delivery({ recipient: true })
    await query("INSERT INTO public.notification_routes(workspace_id,event_type,user_id) VALUES($1,'request.created',$2)", [workspace, user])
    await query('DELETE FROM public.workspace_users WHERE workspace_id=$1 AND user_id=$2', [workspace, user])
    expect(await run(() => processDeliveriesForEvent(removed))).toMatchObject({ sent: 0 })
    const entity = await request()
    expect(await run(() => dispatchEvent(workspace, 'request.created', { title: 'Private future title', requestId: entity }, { entityType: 'request', entityId: entity }))).toMatchObject({ attempted: 0 })
    expect(calls).toHaveLength(0)
    await query("DELETE FROM public.notification_routes WHERE workspace_id=$1", [workspace])
    await query("INSERT INTO public.workspace_users(workspace_id,user_id,role_id) SELECT $1,$2,id FROM public.roles WHERE name='viewer'", [workspace, user])
  })

  test('actual requester deletion cancels an earlier 429 creation delivery', async () => {
    const entity = await request()
    const key = await delivery({ entity })
    vi.stubGlobal('fetch', async () => Response.json({ ok: false, error_code: 429, description: 'Retry', parameters: { retry_after: 600 } }))
    expect(await run(() => processDeliveriesForEvent(key))).toMatchObject({ failed: 1, pendingRetry: 1 })
    await deleteRequest(entity)
    calls.length = 0
    telegram()
    await query('UPDATE public.notification_deliveries SET next_attempt_at=now() WHERE event_key=$1', [key])
    expect(await run(() => processDeliveriesForEvent(key))).toMatchObject({ attempted: 0, sent: 0 })
    expect(calls).toHaveLength(0)
    expect((await query('SELECT status,cancelled_at FROM public.notification_deliveries WHERE event_key=$1', [key]))[0]).toMatchObject({ status: 'failed', cancelled_at: expect.any(Date) })
  })

  test('late success after deletion records its message and retries failed Telegram cleanup durably', async () => {
    const entity = await request()
    const key = await delivery({ entity })
    const sent = Promise.withResolvers<Response>(), started = Promise.withResolvers<void>()
    vi.stubGlobal('fetch', async () => { started.resolve(); return sent.promise })
    const sending = run(() => processDeliveriesForEvent(key))
    await started.promise
    await deleteRequest(entity)
    vi.stubGlobal('fetch', async () => Response.json({ ok: false, error_code: 429, description: 'Cleanup throttled', parameters: { retry_after: 600 } }))
    sent.resolve(Response.json({ ok: true, result: { message_id: 99 } }))
    expect(await sending).toMatchObject({ sent: 0 })
    const [pending] = await query('SELECT status,telegram_message_id,cleanup_pending,telegram_deleted_at,next_attempt_at FROM public.notification_deliveries WHERE event_key=$1', [key])
    expect(pending).toMatchObject({ status: 'sent', telegram_message_id: '99', cleanup_pending: true, telegram_deleted_at: null })
    expect(pending.next_attempt_at.getTime()).toBeGreaterThan(Date.now() + 590_000)
    await query('UPDATE public.notification_deliveries SET next_attempt_at=now() WHERE event_key=$1', [key])
    telegram()
    await run(() => processDeliveriesForEvent(key))
    expect((await query('SELECT cleanup_pending,telegram_deleted_at FROM public.notification_deliveries WHERE event_key=$1', [key]))[0]).toMatchObject({ cleanup_pending: false, telegram_deleted_at: expect.any(Date) })
  })

  test('a late original edit invalidates an older deletion receipt and queues cleanup again', async () => {
    const entity = await request(), key = await delivery({ entity })
    const [job] = await query("UPDATE public.notification_deliveries SET status='sent',telegram_message_id=123 WHERE event_key=$1 RETURNING id,claim_token", [key])
    await deleteRequest(entity)
    await run(() => defaultFollowUpIO.markDeleted(job.id, job.claim_token))
    await run(() => defaultFollowUpIO.persistKeyboard(job.id, null))
    await expect(run(() => defaultFollowUpIO.markDeleted(job.id, job.claim_token))).rejects.toThrow('changed during Telegram cleanup')
    expect((await query('SELECT cleanup_pending,telegram_deleted_at FROM public.notification_deliveries WHERE id=$1', [job.id]))[0])
      .toMatchObject({ cleanup_pending: true, telegram_deleted_at: null })
    telegram()
    await run(() => processDeliveriesForEvent(key))
    expect((await query('SELECT cleanup_pending,telegram_deleted_at FROM public.notification_deliveries WHERE id=$1', [job.id]))[0])
      .toMatchObject({ cleanup_pending: false, telegram_deleted_at: expect.any(Date) })
  })

  test('follow-up 429 keeps the outbox retryable and preserves successful original progress', async () => {
    const entity = await request()
    const key = `followup:${randomUUID()}`
    const originals = [await delivery({ entity }), await delivery({ entity })]
    await query("UPDATE public.notification_deliveries SET status='sent',telegram_message_id=CASE WHEN event_key=$1 THEN 111 ELSE 112 END WHERE event_key=ANY($2::text[])", [originals[0], originals])
    await query("INSERT INTO public.notification_outbox(workspace_id,event_type,entity_type,entity_id,event_key,payload) VALUES($1,'request.status_changed','request',$2,$3,'{\"title\":\"Private request\",\"status\":\"completed\"}')", [workspace, entity, key])
    calls.length = 0
    let throttle = true
    vi.stubGlobal('fetch', async (url: string, init: RequestInit) => {
      const body = JSON.parse(String(init.body)) as Record<string, unknown>
      calls.push({ method: url.split('/').at(-1)!, body })
      return body.message_id === 112 && throttle ? Response.json({ ok: false, error_code: 429, description: 'Retry edit', parameters: { retry_after: 600 } }) : Response.json({ ok: true, result: true })
    })
    expect(await run(() => processOutboxEvent(key))).toMatchObject({ dispatched: 0, failed: 1, pendingRetry: 1 })
    const [pending] = await query('SELECT status,next_attempt_at FROM public.notification_outbox WHERE event_key=$1', [key])
    expect(pending.status).toBe('pending')
    expect(pending.next_attempt_at.getTime()).toBeGreaterThan(Date.now() + 590_000)
    calls.length = 0
    throttle = false
    await query('UPDATE public.notification_outbox SET next_attempt_at=now() WHERE event_key=$1', [key])
    expect(await run(() => processOutboxEvent(key))).toMatchObject({ dispatched: 1, failed: 0 })
    expect(calls.filter(call => call.method === 'editMessageText').map(call => call.body.message_id)).toEqual([112])
  })
  test('expired outbox failure cannot overwrite the later successful dispatch', async () => {
    const entity = await request(), key = `outbox-lease:${randomUUID()}`
    await query("INSERT INTO public.notification_outbox(workspace_id,event_type,entity_type,entity_id,event_key,payload) VALUES($1,'request.created','request',$2,$3,'{\"title\":\"Private request\"}')", [workspace, entity, key])
    const started = Promise.withResolvers<void>(), release = Promise.withResolvers<void>()
    const first = run(() => processOutboxEvent(key), async (sql, values) => {
      const rows = await query(sql, values)
      if (sql.includes('FROM public.notification_routes AS route')) {
        started.resolve()
        await release.promise
        throw new Error('Old route read failed')
      }
      return rows
    })
    await started.promise
    await query("UPDATE public.notification_outbox SET last_attempt_at=now()-interval '10 minutes' WHERE event_key=$1", [key])
    telegram()
    expect(await run(() => processOutboxEvent(key))).toMatchObject({ dispatched: 1 })
    release.resolve()
    expect(await first).toMatchObject({ dispatched: 0, failed: 0, pendingRetry: 0 })
    expect((await query('SELECT status FROM public.notification_outbox WHERE event_key=$1', [key]))[0].status).toBe('dispatched')
  })

  test('scheduled completion atomically stores its provider identity and retry-after', async () => {
    const schedule = randomUUID(), occurrence = randomUUID(), chatId = `scheduled-${randomUUID()}`
    await query("INSERT INTO public.telegram_groups(chat_id,title,type,active,workspace_id) VALUES($1,'Fixture','supergroup',true,$2)", [chatId, workspace])
    await query("INSERT INTO public.scheduled_message_schedules(id,workspace_id,group_chat_id,starts_on,frequency,body,message_type) VALUES($1,$2,$3,current_date,'once','Fixture','announcement')", [schedule, workspace, chatId])
    await query("INSERT INTO public.scheduled_message_occurrences(id,workspace_id,schedule_id,occurrence_on,send_on,body,message_type) VALUES($1,$2,$3,current_date,now(),'Fixture','announcement')", [occurrence, workspace, schedule])
    await query("SELECT moc_private.queue_scheduled_message($1,'send')", [occurrence])
    const [job] = await query('SELECT event_key FROM public.notification_deliveries WHERE scheduled_occurrence_id=$1', [occurrence])
    vi.stubGlobal('fetch', async () => Response.json({ ok: false, error_code: 429, description: 'Retry scheduled send', parameters: { retry_after: 600 } }))
    expect(await run(() => processDeliveriesForEvent(job.event_key))).toMatchObject({ failed: 1, pendingRetry: 1 })
    const [pending] = await query('SELECT status,next_attempt_at,attempt_count FROM public.notification_deliveries WHERE event_key=$1', [job.event_key])
    expect(pending).toMatchObject({ status: 'pending', attempt_count: 1 })
    expect(pending.next_attempt_at.getTime()).toBeGreaterThan(Date.now() + 590_000)
    await query('UPDATE public.notification_deliveries SET next_attempt_at=now() WHERE event_key=$1', [job.event_key])
    telegram()
    expect(await run(() => processDeliveriesForEvent(job.event_key))).toMatchObject({ sent: 1 })
    expect((await query('SELECT state,telegram_message_id,delivery_lease,delivery_claim FROM public.scheduled_message_occurrences WHERE id=$1', [occurrence]))[0])
      .toMatchObject({ state: 'sent', telegram_message_id: '801', delivery_lease: null, delivery_claim: null })
    expect((await query('SELECT status,attempt_count,telegram_message_id FROM public.notification_deliveries WHERE event_key=$1', [job.event_key]))[0])
      .toMatchObject({ status: 'sent', attempt_count: 2, telegram_message_id: '801' })
  })

  test('crashed resend quarantines its unknown outcome and fences the obsolete completion', async () => {
    const schedule = randomUUID(), occurrence = randomUUID(), chatId = `scheduled-${randomUUID()}`
    await query("INSERT INTO public.telegram_groups(chat_id,title,type,active,workspace_id) VALUES($1,'Fixture','supergroup',true,$2)", [chatId, workspace])
    await query("INSERT INTO public.scheduled_message_schedules(id,workspace_id,group_chat_id,starts_on,frequency,body,message_type) VALUES($1,$2,$3,current_date,'once','Fixture','announcement')", [schedule, workspace, chatId])
    await query("INSERT INTO public.scheduled_message_occurrences(id,workspace_id,schedule_id,occurrence_on,send_on,body,message_type,state,telegram_message_id) VALUES($1,$2,$3,current_date,now(),'Fixture','announcement','sent',700)", [occurrence, workspace, schedule])
    await query("SELECT moc_private.queue_scheduled_message($1,'resend')", [occurrence])
    const [job] = await query("UPDATE public.notification_deliveries SET status='processing',last_attempt_at=now(),claim_token=gen_random_uuid() WHERE scheduled_occurrence_id=$1 RETURNING id,claim_token", [occurrence])
    expect((await query('SELECT public.begin_scheduled_delivery($1,$2) AS result', [job.id, job.claim_token]))[0].result.occurrence.id).toBe(occurrence)
    await query("UPDATE public.scheduled_message_occurrences SET lease_until=now()-interval '1 minute' WHERE id=$1", [occurrence])
    await query('SELECT public.recover_scheduled_deliveries()')
    expect((await query('SELECT state,telegram_message_id,delivery_lease,delivery_claim FROM public.scheduled_message_occurrences WHERE id=$1', [occurrence]))[0])
      .toMatchObject({ state: 'sent', telegram_message_id: '700', delivery_lease: null, delivery_claim: null })
    const [quarantined] = await query('SELECT status,last_error,telegram_message_id,claim_token FROM public.notification_deliveries WHERE id=$1', [job.id])
    expect(quarantined).toMatchObject({ status: 'failed', last_error: 'Send outcome unknown; automatic resend disabled', telegram_message_id: null })
    expect(quarantined.claim_token).not.toBe(job.claim_token)
    expect((await query('SELECT public.finish_scheduled_delivery($1,1,999,NULL,false,$2,false,NULL) AS result', [job.id, job.claim_token]))[0].result).toBe(false)
    calls.length = 0
    telegram()
    await run(() => processDeliveriesForEvent(`scheduled:${occurrence}:resend:1`))
    expect(calls).toHaveLength(0)
    expect((await query('SELECT state,telegram_message_id FROM public.scheduled_message_occurrences WHERE id=$1', [occurrence]))[0])
      .toMatchObject({ state: 'sent', telegram_message_id: '700' })
  })

})
