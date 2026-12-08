import { randomUUID } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import { Pool, type PoolClient } from 'pg'
import { afterAll, beforeAll, describe, expect, test } from 'vitest'
import { operations as telegramOperations } from '../../apps/api/server/platform/telegram.js'

const databaseUrl = process.env.MOC_TEST_DATABASE_URL
const suite = databaseUrl ? describe : describe.skip
const pool = databaseUrl ? new Pool({ connectionString: databaseUrl }) : null
const workspace = randomUUID()
const actor = randomUUID()
const viewer = randomUUID()
const chat = `scheduled-integrity-${randomUUID()}`

async function connection(user = actor): Promise<PoolClient> {
    if (!pool) throw new Error('Local database is required')
    const client = await pool.connect()
    await client.query('BEGIN')
    await client.query('SET LOCAL ROLE moc_worker')
    await client.query("SELECT set_config('moc.user_id',$1,true),set_config('moc.workspace_id',$2,true)", [user, workspace])
    return client
}
async function transact<T>(run: (client: PoolClient) => Promise<T>, user = actor): Promise<T> {
    const client = await connection(user)
    try { const result = await run(client); await client.query('COMMIT'); return result }
    catch (error) { await client.query('ROLLBACK'); throw error }
    finally { client.release() }
}
async function create(client: PoolClient, overrides: Record<string, unknown> = {}): Promise<string> {
    const data = { messageType: 'attendance', body: 'Integrity attendance', attendeeIds: [actor, viewer], attendanceGroups: [], followUpMinutes: 60, groupChatId: chat, startsOn: new Date(Date.now() + 86400000).toISOString(), frequency: 'daily', ...overrides }
    const result = await client.query<{id:string}>('SELECT public.create_scheduled_schedule($1,$2,$3) AS id', [actor, workspace, data])
    return result.rows[0]!.id
}
async function occurrences(client: PoolClient, schedule: string): Promise<Array<{id:string;revision:number;content_revision:number;delay:number;follow_up_minutes:number}>> {
    return (await client.query<{id:string;revision:number;content_revision:number;delay:number;follow_up_minutes:number}>(`SELECT p.id,p.revision,p.content_revision,p.follow_up_minutes,extract(epoch FROM (c.send_on-p.send_on))/60 AS delay
        FROM public.scheduled_message_occurrences p JOIN public.scheduled_message_occurrences c ON c.parent_occurrence_id=p.id
        WHERE p.schedule_id=$1 ORDER BY p.occurrence_on`, [schedule])).rows
}

suite('scheduled-message integrity on PostgreSQL', () => {
    beforeAll(async () => {
        if (!pool) return
        process.env.DATABASE_URL = databaseUrl
        const migration = await readFile('neon/database/scheduled-message-integrity.sql', 'utf8')
        const client = await pool.connect()
        try {
            await client.query('BEGIN')
            await client.query(migration)
            await client.query(migration)
        } finally {
            await client.query('ROLLBACK')
            client.release()
        }
        await pool.query('INSERT INTO public.workspaces(id,name,slug) VALUES($1,$2,$3)', [workspace, `Scheduled integrity ${workspace}`, `scheduled-integrity-${workspace}`])
        for (const [id,name,role] of [[actor,'Integrity editor','admin'], [viewer,'Integrity viewer','viewer']]) {
            await pool.query('INSERT INTO moc_auth."user"(id,name,email) VALUES($1,$2,$3)', [id,name,`${id}@example.test`])
            await pool.query('INSERT INTO public.users(id,name,surname,email) VALUES($1,$2,$3,$4)', [id,name,'Test',`${id}@example.test`])
            await pool.query('INSERT INTO public.workspace_users(workspace_id,user_id,role_id) SELECT $1,$2,id FROM public.roles WHERE name=$3', [workspace,id,role])
        }
        await pool.query("INSERT INTO public.telegram_groups(chat_id,title,type,active,workspace_id) VALUES($1,'Integrity group','supergroup',true,$2)", [chat,workspace])
    })
    afterAll(async () => {
        if (!pool) return
        try {
            await pool.query('DELETE FROM public.workspaces WHERE id=$1', [workspace])
            await pool.query('DELETE FROM public.users WHERE id=ANY($1::uuid[])', [[actor,viewer]])
            await pool.query('DELETE FROM moc_auth."user" WHERE id=ANY($1::uuid[])', [[actor,viewer]])
        } finally { await pool.end() }
    })

    test('keeps occurrence delays isolated, persists them during materialization, and honors future/series scopes', async () => {
        await transact(async client => {
            const schedule = await create(client)
            const before = await occurrences(client,schedule)
            const first = before[0]!
            await client.query("SELECT public.change_scheduled_occurrence($1,$2,$3,'followUpMinutes','120','occurrence')", [actor,first.id,first.revision])
            await client.query('SELECT public.materialize_scheduled_messages($1)', [schedule])
            let rows = await occurrences(client,schedule)
            expect(rows.slice(0,3).map(row => Number(row.delay))).toEqual([120,60,60])
            expect(rows[0]!.revision).toBe(first.revision+1)
            expect(rows[0]!.follow_up_minutes).toBe(120)
            const second=rows[1]!
            await client.query("SELECT public.change_scheduled_occurrence($1,$2,$3,'followUpMinutes','180','future')", [actor,second.id,second.revision])
            rows=await occurrences(client,schedule)
            expect(rows.slice(0,3).map(row => Number(row.delay))).toEqual([120,180,180])
            await client.query("SELECT public.change_scheduled_occurrence($1,$2,$3,'followUpMinutes','240','series')", [actor,first.id,rows[0]!.revision])
            expect((await occurrences(client,schedule)).slice(0,3).map(row => Number(row.delay))).toEqual([240,240,240])
        })
    })

    test('preserves the effective historical delay when a series edit cannot move its sent follow-up', async () => {
        await transact(async client => {
            const schedule=await create(client)
            const first=(await occurrences(client,schedule))[0]!
            await client.query("UPDATE public.scheduled_message_occurrences SET state='sent',telegram_message_id=99010 WHERE id=$1 OR parent_occurrence_id=$1",[first.id])
            await client.query("SELECT public.change_scheduled_occurrence($1,$2,$3,'followUpMinutes','180','future')",[actor,first.id,first.revision])
            const rows=await occurrences(client,schedule)
            expect(rows.slice(0,3).map(row => Number(row.delay))).toEqual([60,180,180])
            expect(rows[0]!.follow_up_minutes).toBe(60)
        })
    })

    test('retries failed Telegram deletion using the same durable job without resurrecting sends', async () => {
        await transact(async client => {
            const schedule=await create(client,{frequency:'once'})
            const first=(await occurrences(client,schedule))[0]!
            await client.query("UPDATE public.scheduled_message_occurrences SET state='sent',telegram_message_id=99001 WHERE id=$1", [first.id])
            await client.query("SELECT public.delete_scheduled_occurrence($1,$2,$3,'occurrence')", [actor,first.id,first.revision])
            const job=(await client.query<{id:string}>("UPDATE public.notification_deliveries SET status='failed',last_error='Transient cleanup failure' WHERE scheduled_occurrence_id=$1 AND scheduled_operation='delete' RETURNING id", [first.id])).rows[0]!
            await client.query("UPDATE public.scheduled_message_occurrences SET last_sync_error='Transient cleanup failure' WHERE id=$1", [first.id])
            const cancelled=(await client.query<{revision:number}>('SELECT revision FROM public.scheduled_message_occurrences WHERE id=$1',[first.id])).rows[0]!
            const retry=await client.query<{affected:string[]}>("SELECT public.delete_scheduled_occurrence($1,$2,$3,'occurrence') AS affected", [actor,first.id,cancelled.revision])
            expect(retry.rows[0]!.affected).toContain(first.id)
            expect((await client.query('SELECT id,status FROM public.notification_deliveries WHERE id=$1',[job.id])).rows).toEqual([{id:job.id,status:'pending'}])
            expect((await client.query('SELECT state,revision FROM public.scheduled_message_occurrences WHERE id=$1',[first.id])).rows[0]).toEqual({state:'cancelled',revision:cancelled.revision})
            expect((await client.query("SELECT count(*)::integer AS count FROM public.notification_deliveries WHERE scheduled_occurrence_id=$1 AND scheduled_operation='delete'",[first.id])).rows[0]!.count).toBe(1)
        })
    })

    test('queues cleanup for an already cancelled Telegram post with no previous delete job', async () => {
        await transact(async client => {
            const schedule=await create(client,{frequency:'once'})
            const first=(await occurrences(client,schedule))[0]!
            await client.query("UPDATE public.scheduled_message_occurrences SET state='cancelled',telegram_message_id=99011 WHERE id=$1",[first.id])
            const result=await client.query<{affected:string[]}>("SELECT public.delete_scheduled_occurrence($1,$2,$3,'occurrence') AS affected",[actor,first.id,first.revision])
            expect(result.rows[0]!.affected).toContain(first.id)
            expect((await client.query("SELECT status FROM public.notification_deliveries WHERE scheduled_occurrence_id=$1 AND scheduled_operation='delete'",[first.id])).rows).toEqual([{status:'pending'}])
        })
    })

    test('rejects a stale delete after waiting for the occurrence lock', async () => {
        const data=await transact(async client => { const schedule=await create(client,{frequency:'once'});return (await occurrences(client,schedule))[0]! })
        const holder=await connection()
        const waiter=await connection()
        try {
            await holder.query("UPDATE public.scheduled_message_occurrences SET body='Concurrent changed body',revision=revision+1 WHERE id=$1",[data.id])
            await waiter.query("SET LOCAL application_name='scheduled-integrity-delete-waiter'")
            const pending=waiter.query("SELECT public.delete_scheduled_occurrence($1,$2,$3,'occurrence')",[actor,data.id,data.revision]).then(() => null, (error: unknown) => error)
            let waiting=false
            for(let attempt=0;attempt<100&&!waiting;attempt++) {
                waiting=(await pool!.query<{waiting:boolean}>("SELECT EXISTS(SELECT 1 FROM pg_stat_activity WHERE application_name='scheduled-integrity-delete-waiter' AND wait_event_type='Lock') AS waiting")).rows[0]!.waiting
                if(!waiting) await new Promise(resolve => setTimeout(resolve,10))
            }
            expect(waiting).toBe(true)
            await holder.query('COMMIT')
            expect(String(await pending)).toContain('Message changed; reopen it before deleting')
            await waiter.query('ROLLBACK')
        } finally { await holder.query('ROLLBACK');await waiter.query('ROLLBACK');holder.release();waiter.release() }
    })

    test('serializes simultaneous creation retries and rejects a changed payload for the same receipt', async () => {
        const key=randomUUID()
        const first=await connection()
        const second=await connection()
        const data={idempotencyKey:key,messageType:'announcement',body:'One send now',attendeeIds:[],attendanceGroups:[],followUpMinutes:null,groupChatId:chat,sendNow:true}
        try {
            const id=(await first.query<{id:string}>('SELECT public.create_scheduled_schedule($1,$2,$3) AS id',[actor,workspace,data])).rows[0]!.id
            const retry=second.query<{id:string}>('SELECT public.create_scheduled_schedule($1,$2,$3) AS id',[actor,workspace,data])
            await first.query('COMMIT')
            expect((await retry).rows[0]!.id).toBe(id)
            await second.query('COMMIT')
            expect((await pool!.query("SELECT count(*)::integer AS count FROM public.notification_deliveries q JOIN public.scheduled_message_occurrences o ON o.id=q.scheduled_occurrence_id WHERE o.schedule_id=$1 AND q.scheduled_operation='send'",[id])).rows[0]!.count).toBe(1)
            await expect(transact(client => client.query('SELECT public.create_scheduled_schedule($1,$2,$3)',[actor,workspace,{...data,body:'Changed content'}]))).rejects.toThrow('already has different details')
        } finally { await first.query('ROLLBACK');await second.query('ROLLBACK');first.release();second.release() }
    })

    test('lets independent RSVPs share a content revision and still rejects genuinely edited content', async () => {
        const primary=await transact(async client => {
            const schedule=await create(client,{frequency:'once'})
            const row=(await occurrences(client,schedule))[0]!
            await client.query("UPDATE public.scheduled_message_occurrences SET state='sent',telegram_message_id=99002 WHERE id=$1",[row.id])
            await client.query("INSERT INTO public.scheduled_message_responses(occurrence_id,user_id,name) VALUES($1,$2,'Editor'),($1,$3,'Viewer')",[row.id,actor,viewer])
            return row
        })
        await Promise.all([
            transact(client => client.query("SELECT public.respond_scheduled_attendance($1,$2,$3,'attending','09:00',NULL,NULL)",[actor,primary.id,primary.content_revision])),
            transact(client => client.query("SELECT public.respond_scheduled_attendance($1,$2,$3,'attending','10:00',NULL,NULL)",[viewer,primary.id,primary.content_revision]),viewer),
        ])
        await transact(async client => {
            const current=(await client.query<{revision:number}>('SELECT revision FROM public.scheduled_message_occurrences WHERE id=$1',[primary.id])).rows[0]!
            await client.query("SELECT public.change_scheduled_occurrence($1,$2,$3,'body','New meaningful content','occurrence')",[actor,primary.id,current.revision])
        })
        await expect(transact(client => client.query("SELECT public.respond_scheduled_attendance($1,$2,$3,'attending','11:00',NULL,NULL)",[viewer,primary.id,primary.content_revision]),viewer)).rejects.toThrow('Message changed')
    })

    test('requires the observed manual-send revision at both queue and delivery time', async () => {
        const primary=await transact(async client => {
            const schedule=await create(client,{frequency:'once'})
            const occurrence=(await occurrences(client,schedule))[0]!
            await client.query("SELECT public.change_scheduled_occurrence($1,$2,$3,'body','Edited before confirmation','occurrence')",[actor,occurrence.id,occurrence.revision])
            return occurrence
        })
        await expect(transact(client => client.query('SELECT public.request_scheduled_send($1,$2,$3)',[actor,primary.id,primary.revision]))).rejects.toThrow('Message changed')
        await transact(async client => {
            const revision=primary.revision+1
            await client.query('SELECT public.request_scheduled_send($1,$2,$3)',[actor,primary.id,revision])
            await client.query("SELECT public.change_scheduled_occurrence($1,$2,$3,'body','Edited after confirmation','occurrence')",[actor,primary.id,revision])
            const {rows:[job]}=await client.query<{id:string;claim_token:string}>(`UPDATE public.notification_deliveries SET status='processing'
                WHERE scheduled_occurrence_id=$1 AND scheduled_operation='send' RETURNING id,claim_token`,[primary.id])
            const result=await client.query('SELECT public.begin_scheduled_delivery($1,$2) AS snapshot',[job!.id,job!.claim_token])
            expect(result.rows).toEqual([{snapshot:null}])
            const queued=await client.query(`SELECT o.state AS occurrence_state,q.status AS job_status,q.payload->'manual' AS manual,q.next_attempt_at=o.send_on AS at_scheduled_time
                FROM public.notification_deliveries q JOIN public.scheduled_message_occurrences o ON o.id=q.scheduled_occurrence_id WHERE q.id=$1`,[job!.id])
            expect(queued.rows).toEqual([{occurrence_state:'scheduled',job_status:'pending',manual:null,at_scheduled_time:true}])
        })
    })

    test('retains the confirmed Telegram identity through ambiguous and expired resend attempts', async () => {
        for (const outcome of ['ambiguous','expired']) {
            await transact(async client => {
                const schedule=await create(client,{frequency:'once'})
                const primary=(await occurrences(client,schedule))[0]!
                await client.query("UPDATE public.scheduled_message_occurrences SET state='sent',telegram_message_id=99011 WHERE id=$1",[primary.id])
                await client.query('SELECT public.request_scheduled_resend($1,$2,$3)',[actor,primary.id,primary.revision])
                const {rows:[job]}=await client.query<{id:string;claim_token:string}>(`UPDATE public.notification_deliveries SET status='processing'
                    WHERE scheduled_occurrence_id=$1 AND scheduled_operation='resend' RETURNING id,claim_token`,[primary.id])
                const started=await client.query('SELECT public.begin_scheduled_delivery($1,$2) AS snapshot',[job!.id,job!.claim_token])
                expect(started.rows[0]?.snapshot).toBeTruthy()
                if (outcome==='ambiguous') {
                    await client.query("SELECT public.finish_scheduled_delivery($1,$2,NULL,'Telegram disconnected',true,$3,true)",[job!.id,primary.revision+1,job!.claim_token])
                } else {
                    await client.query("UPDATE public.scheduled_message_occurrences SET lease_until=clock_timestamp()-interval '1 second' WHERE id=$1",[primary.id])
                    await client.query('SELECT public.recover_scheduled_deliveries()')
                }
                const result=await client.query(`SELECT o.state,o.telegram_message_id,q.status,q.telegram_message_id AS resend_message_id
                    FROM public.scheduled_message_occurrences o JOIN public.notification_deliveries q ON q.scheduled_occurrence_id=o.id WHERE q.id=$1`,[job!.id])
                expect(result.rows).toEqual([{state:'sent',telegram_message_id:'99011',status:'failed',resend_message_id:null}])
            })
        }
    })

    test('rejects deterministic initial roster overflow before any schedule is persisted', async () => {
        const client=await connection()
        try {
            expect(await create(client,{messageType:'announcement',attendeeIds:[],followUpMinutes:null,body:'{{date:9999-12-31}} at {{time:08:00}}',frequency:'once'})).toMatch(/^[0-9a-f-]{36}$/)
            await client.query('UPDATE public.users SET name=$1 WHERE id=$2',['A'.repeat(1300),actor])
            await expect(create(client,{body:'B'.repeat(2900),frequency:'once'})).rejects.toThrow('text limit')
        } finally { await client.query('ROLLBACK');client.release() }
    })

    test('replays a committed API create after an ancillary snapshot failure', async () => {
        const key=randomUUID()
        const data={idempotencyKey:key,messageType:'announcement',body:'Readback retry',groupChatId:chat,startsOn:new Date(Date.now()+86400000).toISOString(),frequency:'once'}
        const client=await connection()
        const failingClient={query:async () => { throw new Error('Injected snapshot read failure') }} as unknown as PoolClient
        try {
            const operation=telegramOperations['scheduled.mutate']!
            await expect(operation.run({userId:actor,workspaceId:workspace,db:failingClient},{op:'schedule.create',data})).rejects.toThrow('Injected snapshot read failure')
            const saved=(await pool!.query<{schedule_id:string}>('SELECT schedule_id FROM moc_private.scheduled_creation_receipts WHERE workspace_id=$1 AND idempotency_key=$2',[workspace,key])).rows[0]!
            expect(saved.schedule_id).toBeTruthy()
            const snapshot=await operation.run({userId:actor,workspaceId:workspace,db:client},{op:'schedule.create',data}) as {schedules:Array<{id:string}>}
            expect(snapshot.schedules.filter(schedule => schedule.id===saved.schedule_id)).toHaveLength(1)
            expect((await pool!.query('SELECT count(*)::integer AS count FROM public.scheduled_message_occurrences WHERE schedule_id=$1',[saved.schedule_id])).rows[0]!.count).toBe(1)
            await client.query('COMMIT')
        } finally { await client.query('ROLLBACK');client.release() }
    })


    test('dispatches a Send now create through the real queue immediately and posts only once on receipt replay', async () => {
        const previousFetch=globalThis.fetch
        const previousToken=process.env.TELEGRAM_BOT_TOKEN
        const key=randomUUID()
        const data={idempotencyKey:key,messageType:'announcement',body:'Immediate dispatch',groupChatId:chat,sendNow:true}
        let posts=0
        process.env.TELEGRAM_BOT_TOKEN='scheduled-integrity-fixture'
        globalThis.fetch=async (input) => {
            if (!String(input).startsWith('https://api.telegram.org/botscheduled-integrity-fixture/')) throw new Error('Unexpected external request')
            posts+=1
            return new Response(JSON.stringify({ok:true,result:{message_id:99003}}),{status:200})
        }
        try {
            const {mutateScheduledMessages}=await import('../../apps/api/server/scheduled-messages/handler.js')
            await mutateScheduledMessages(actor,workspace,{op:'schedule.create',data})
            await mutateScheduledMessages(actor,workspace,{op:'schedule.create',data})
            expect(posts).toBe(1)
            const result=await pool!.query(`SELECT o.state,o.telegram_message_id,q.status
                FROM moc_private.scheduled_creation_receipts receipt
                JOIN public.scheduled_message_occurrences o ON o.schedule_id=receipt.schedule_id
                JOIN public.notification_deliveries q ON q.scheduled_occurrence_id=o.id AND q.scheduled_operation='send'
                WHERE receipt.workspace_id=$1 AND receipt.idempotency_key=$2`,[workspace,key])
            expect(result.rows).toEqual([{state:'sent',telegram_message_id:'99003',status:'sent'}])
        } finally {
            globalThis.fetch=previousFetch
            if (previousToken===undefined) delete process.env.TELEGRAM_BOT_TOKEN
            else process.env.TELEGRAM_BOT_TOKEN=previousToken
        }
    })

})
