import { randomUUID } from 'node:crypto'
import { Pool, type PoolClient, type QueryResultRow } from 'pg'
import { afterAll, beforeAll, describe, expect, test } from 'vitest'
import { withActor } from '@moc/backend/database'
import { scheduledSnapshot } from '../../../../../apps/api/server/scheduled-messages/handler.js'
import { checkInAttendance, scheduledRpc } from '../../../../../apps/api/server/scheduled-messages/store.js'

const databaseUrl=process.env.MOC_TEST_DATABASE_URL
const suite=databaseUrl?describe:describe.skip
const pool=databaseUrl?new Pool({connectionString:databaseUrl}):null
const workspaceId=randomUUID()
const actorId=randomUUID()
const attendeeId=randomUUID()
const scheduleId=randomUUID()
const occurrenceIds={scheduled:randomUUID(),sending:randomUUID(),sent:randomUUID(),cancelled:randomUUID(),unknown:randomUUID(),retry:randomUUID()}
const attendanceScheduleId=randomUUID()
const attendanceOccurrenceIds={primary:randomUUID(),followUp:randomUUID()}
const chatId=`scheduled-api-${randomUUID()}`
const timezone='Pacific/Auckland'

type Snapshot=Awaited<ReturnType<typeof scheduledSnapshot>> & {workspaceTimezone:string;occurrences:Array<{id:string;state:string}>}

async function runSnapshot(view:'active'|'history'):Promise<{snapshot:Snapshot;statements:string[]}> {
  if(!pool) throw new Error('MOC_TEST_DATABASE_URL is required')
  return withActor({userId:actorId,workspaceId,role:'moc_app'},async client=>{
    const statements:string[]=[]
    const tracedClient={query:async(text:string,values:readonly unknown[]=[]):Promise<{rows:QueryResultRow[]}>=>{
      statements.push(text)
      return client.query(text,[...values])
    }} as unknown as PoolClient
    const snapshot=await scheduledSnapshot(workspaceId,tracedClient,false,view) as Snapshot
    return {snapshot,statements}
  })
}

suite('scheduled-message API snapshot against the migrated PostgreSQL schema',()=>{
  beforeAll(async()=>{
    if(!pool) return
    process.env.DATABASE_URL=databaseUrl
    await pool.query('INSERT INTO moc_auth."user" (id,name,email) VALUES ($1,$2,$3)',[actorId,'Scheduled API Integration',`${actorId}@example.test`])
    await pool.query('INSERT INTO public.users (id,name,surname,email) VALUES ($1,$2,$3,$4)',[actorId,'Scheduled','Integration',`${actorId}@example.test`])
    await pool.query('INSERT INTO moc_auth."user" (id,name,email) VALUES ($1,$2,$3)',[attendeeId,'Scheduled API Attendee',`${attendeeId}@example.test`])
    await pool.query('INSERT INTO public.users (id,name,surname,email) VALUES ($1,$2,$3,$4)',[attendeeId,'Scheduled','Attendee',`${attendeeId}@example.test`])
    await pool.query('INSERT INTO public.workspaces (id,name,slug) VALUES ($1,$2,$3)',[workspaceId,`Scheduled API ${workspaceId}`,`scheduled-api-${workspaceId}`])
    const memberType=await pool.query<{id:string}>("SELECT id FROM public.workspace_member_types WHERE workspace_id=$1 AND is_default LIMIT 1",[workspaceId])
    await pool.query(`INSERT INTO public.workspace_users (workspace_id,user_id,role_id,member_type_id)
      SELECT $1,$2,id,$3 FROM public.roles WHERE name='admin'`,[workspaceId,actorId,memberType.rows[0]!.id])
    await pool.query(`INSERT INTO public.workspace_users (workspace_id,user_id,role_id,member_type_id)
      SELECT $1,$2,id,$3 FROM public.roles WHERE name='viewer'`,[workspaceId,attendeeId,memberType.rows[0]!.id])
    await pool.query('INSERT INTO public.notification_settings (workspace_id,timezone) VALUES ($1,$2) ON CONFLICT (workspace_id) DO UPDATE SET timezone=EXCLUDED.timezone',[workspaceId,timezone])
    await pool.query("INSERT INTO public.telegram_groups (chat_id,title,type,active,workspace_id) VALUES ($1,'Scheduled API test','supergroup',true,$2)",[chatId,workspaceId])
    await pool.query(`INSERT INTO public.scheduled_message_schedules
      (id,workspace_id,group_chat_id,starts_on,send_time,frequency,timezone,enabled,body,message_type,attendee_ids,attendance_groups,follow_up_minutes)
      VALUES ($1,$2,$3,current_date,'12:00','daily',$4,true,'API schema smoke','announcement','{}','[]',NULL)`,[scheduleId,workspaceId,chatId,timezone])
    const states:[keyof typeof occurrenceIds,string,number,string|null][]=[
      ['scheduled','scheduled',15,null],
      ['sending','sending',30,null],
      ['sent','sent',-30,null],
      ['cancelled','cancelled',-45,null],
      ['unknown','unknown',-60,null],
      ['retry','scheduled',45,'Retryable delivery error'],
    ]
    for(const [index,[key,state,offset,error]] of states.entries()) {
      await pool.query(`INSERT INTO public.scheduled_message_occurrences
        (id,workspace_id,schedule_id,occurrence_on,send_on,body,message_type,attendee_ids,attendance_groups,state,last_sync_error)
        VALUES ($1,$2,$3,current_date+$4::integer,clock_timestamp()+($5::integer*interval '1 minute'),'API schema smoke','announcement','{}','[]',$6,$7)`,
      [occurrenceIds[key],workspaceId,scheduleId,index,offset,state,error])
    }
    await pool.query(`INSERT INTO public.scheduled_message_schedules
      (id,workspace_id,group_chat_id,starts_on,send_time,frequency,timezone,enabled,body,message_type,attendee_ids,attendance_groups,follow_up_minutes)
      VALUES ($1,$2,$3,current_date,'08:00','once',$4,true,'Attendance race','attendance',ARRAY[$5::uuid],'[]',60)`,
    [attendanceScheduleId,workspaceId,chatId,timezone,attendeeId])
    await pool.query(`INSERT INTO public.scheduled_message_occurrences
      (id,workspace_id,schedule_id,attendee_ids,occurrence_on,send_on,body,message_type,attendance_groups,state,telegram_message_id,post_role,parent_occurrence_id)
      VALUES ($1,$2,$3,ARRAY[$4::uuid],current_date+10,clock_timestamp(),'Attendance race','attendance','[]','sent',7100,'primary',NULL),
             ($5,$2,$3,ARRAY[$4::uuid],current_date+11,clock_timestamp(),'Attendance race','attendance','[]','sent',7101,'follow_up',$1)`,
    [attendanceOccurrenceIds.primary,workspaceId,attendanceScheduleId,attendeeId,attendanceOccurrenceIds.followUp])
    await pool.query(`INSERT INTO public.scheduled_message_responses
      (occurrence_id,user_id,name,status,arrival_time,group_id,decline_reason,checked_in_at)
      VALUES ($1,$2,'Scheduled API Attendee','awaiting',NULL,NULL,NULL,NULL)`,[attendanceOccurrenceIds.primary,attendeeId])
  })

  afterAll(async()=>{
    if(!pool) return
    try {
      await pool.query('DELETE FROM public.workspaces WHERE id=$1',[workspaceId])
      await pool.query('DELETE FROM public.users WHERE id=ANY($1::uuid[])',[[actorId,attendeeId]])
      await pool.query('DELETE FROM moc_auth."user" WHERE id=ANY($1::uuid[])',[[actorId,attendeeId]])
    } finally { await pool.end() }
  })

  test('uses the real workspace timezone function and selects the new active and history states',async()=>{
    if(!pool) throw new Error('MOC_TEST_DATABASE_URL is required')
    const expectedTimezone=await pool.query<{workspace_timezone:string}>('SELECT public.workspace_timezone($1::uuid) AS workspace_timezone',[workspaceId])
    const active=await runSnapshot('active')
    const history=await runSnapshot('history')
    const activeIds=active.snapshot.occurrences.map(row=>row.id)
    const historyIds=history.snapshot.occurrences.map(row=>row.id)

    expect(active.snapshot.workspaceTimezone).toBe(expectedTimezone.rows[0]?.workspace_timezone)
    expect(history.snapshot.workspaceTimezone).toBe(expectedTimezone.rows[0]?.workspace_timezone)
    expect(active.snapshot).not.toHaveProperty('templates')
    expect(history.snapshot).not.toHaveProperty('templates')
    expect(activeIds).toEqual(expect.arrayContaining([occurrenceIds.scheduled,occurrenceIds.sending,occurrenceIds.retry]))
    expect(activeIds).not.toEqual(expect.arrayContaining([occurrenceIds.sent,occurrenceIds.cancelled,occurrenceIds.unknown]))
    expect(historyIds).toEqual(expect.arrayContaining([occurrenceIds.sent,occurrenceIds.cancelled,occurrenceIds.unknown,occurrenceIds.retry]))
    expect(historyIds).not.toContain(occurrenceIds.sending)
    expect(active.statements.some(sql=>sql.includes('public.workspace_timezone($1)'))).toBe(true)
    expect([...active.statements,...history.statements].some(sql=>sql.includes('materialize_scheduled_messages'))).toBe(false)
  })

  test('concurrent intent and check-in follow primary-then-child locking and preserve one receipt timestamp',async()=>{
    const checkIn=()=>checkInAttendance(attendeeId,attendanceOccurrenceIds.followUp,workspaceId,chatId,7101)
    const results=await Promise.allSettled([
      checkIn(),
      scheduledRpc('respond_scheduled_attendance',{p_actor:attendeeId,p_id:attendanceOccurrenceIds.primary,p_revision:1,p_status:'attending',p_arrival:'08:00',p_group:null,p_reason:null}),
      checkIn(),
    ])
    const failures=results.filter((result):result is PromiseRejectedResult=>result.status==='rejected')
    expect(failures).toHaveLength(0)
    if(failures[0]) throw failures[0].reason
    const firstResult=results[0]
    const retryResult=results[2]
    if(firstResult?.status!=='fulfilled'||retryResult?.status!=='fulfilled') throw new Error('Concurrent attendance transaction failed')
    const firstCheckIn=firstResult.value
    const retryCheckIn=retryResult.value
    expect(firstCheckIn).not.toBeNull()
    expect(retryCheckIn).toBe(firstCheckIn)
    const response=await pool!.query<{status:string;checked_in_at:string}>('SELECT status,checked_in_at::text AS checked_in_at FROM public.scheduled_message_responses WHERE occurrence_id=$1 AND user_id=$2',[attendanceOccurrenceIds.primary,attendeeId])
    expect(response.rows[0]).toMatchObject({status:'attending'})
    expect(new Date(response.rows[0]!.checked_in_at).toISOString()).toBe(firstCheckIn)
  })

  test('anchors weekly Attendance at the event and preserves a rescheduled pair through rematerialization',async({skip})=>{
    if(!pool) throw new Error('MOC_TEST_DATABASE_URL is required')
    const platform=await pool.query<{current:boolean}>("SELECT to_regclass('moc_migrations.applied') IS NOT NULL AS current")
    skip(!platform.rows[0]?.current,'Requires the Supabase platform migrations')
    const now=Date.now()
    let april=new Date(Date.UTC(new Date(now).getUTCFullYear(),3,1))
    if(april.getTime()-now<9*86_400_000) april=new Date(Date.UTC(april.getUTCFullYear()+1,3,1))
    const sunday=new Date(april.getTime()+((7-april.getUTCDay())%7)*86_400_000)
    const firstDay=sunday.toISOString().slice(0,10)
    const secondDay=new Date(sunday.getTime()+7*86_400_000).toISOString().slice(0,10)
    const eventOn=`${firstDay}T02:30:00+13:00`
    const lead=Math.min(365,Math.max(1,Math.floor((Date.parse(eventOn)-now)/86_400_000)-2))*1440
    const payload={idempotencyKey:randomUUID(),messageType:'attendance',body:'Weekly rehearsal',groupChatId:chatId,attendeeIds:[attendeeId],eventOn,followUpMinutes:lead,frequency:'weekly',untilOn:secondDay}
    const create=()=>scheduledRpc('create_scheduled_schedule',{p_actor:actorId,p_workspace:workspaceId,p_data:payload})
    const schedule=await create()
    expect(await create()).toBe(schedule)

    const pairQuery=()=>pool!.query<{id:string;send_on:Date;revision:number;post_role:string;state:string}>(
      'SELECT id,send_on,revision,post_role,state FROM public.scheduled_message_occurrences WHERE schedule_id=$1 ORDER BY occurrence_on,post_role DESC',[schedule])
    const original=(await pairQuery()).rows
    expect(original).toHaveLength(4)
    const [primary,child,secondPrimary,secondChild]=original
    expect([primary!.post_role,child!.post_role]).toEqual(['primary','follow_up'])
    expect(primary!.send_on.getTime()).toBe(Date.parse(eventOn)-lead*60_000)
    expect(child!.send_on.getTime()).toBe(Date.parse(eventOn))
    expect(secondChild!.send_on.getTime()).toBe(Date.parse(`${secondDay}T02:30:00+12:00`))
    expect(secondChild!.send_on.getTime()-secondPrimary!.send_on.getTime()).toBe(lead*60_000)

    const move=(id:string,revision:number,time:string)=>scheduledRpc('change_scheduled_occurrence',{p_actor:actorId,p_id:id,p_revision:revision,p_field:'eventOn',p_value:time,p_scope:'occurrence'})
    await pool.query("SELECT moc_private.queue_scheduled_message(id,'send') FROM public.scheduled_message_occurrences WHERE id IN ($1,$2)",[primary!.id,child!.id])
    await pool.query(`UPDATE public.notification_deliveries SET
      next_attempt_at=$3,last_error=CASE WHEN scheduled_occurrence_id=$1 THEN 'Provider deferred' ELSE 'Message changed; reopen it before sending' END
      WHERE scheduled_occurrence_id IN ($1,$2)`,[primary!.id,child!.id,eventOn])
    const firstMove=new Date(Date.parse(eventOn)+3_600_000).toISOString()
    await move(primary!.id,primary!.revision,firstMove)
    await expect(move(child!.id,child!.revision,firstMove)).rejects.toThrow('Message changed')
    await scheduledRpc('materialize_scheduled_messages',{p_schedule:schedule})
    const moved=(await pairQuery()).rows
    expect(moved.map(row=>row.id)).toEqual(original.map(row=>row.id))
    expect(moved[0]!.send_on.getTime()).toBe(Date.parse(firstMove)-lead*60_000)
    expect(moved[1]!.send_on.toISOString()).toBe(firstMove)
    expect(moved.slice(2)).toEqual(original.slice(2))
    const queued=await pool.query<{scheduled_occurrence_id:string;next_attempt_at:Date}>(
      'SELECT scheduled_occurrence_id,next_attempt_at FROM public.notification_deliveries WHERE scheduled_occurrence_id IN ($1,$2)',[primary!.id,child!.id])
    expect(queued.rows.find(row=>row.scheduled_occurrence_id===primary!.id)?.next_attempt_at.getTime()).toBe(Date.parse(eventOn))
    expect(queued.rows.find(row=>row.scheduled_occurrence_id===child!.id)?.next_attempt_at.toISOString()).toBe(firstMove)

    await pool.query("UPDATE public.scheduled_message_occurrences SET state='sent',telegram_message_id=7102 WHERE id=$1",[primary!.id])
    const sent=(await pairQuery()).rows[0]
    const earlier=new Date(now+3_600_000).toISOString()
    await move(child!.id,moved[1]!.revision,earlier)
    await scheduledRpc('materialize_scheduled_messages',{p_schedule:schedule})
    const afterSent=(await pairQuery()).rows
    expect(afterSent[0]).toEqual(sent)
    expect(afterSent[1]).toMatchObject({id:child!.id,send_on:new Date(earlier),state:'scheduled'})
    await pool.query("UPDATE public.notification_deliveries SET status='failed' WHERE scheduled_occurrence_id=$1",[child!.id])
    await expect(move(child!.id,afterSent[1]!.revision,firstMove)).rejects.toThrow('failed delivery')

    await pool.query("SELECT moc_private.queue_scheduled_message($1,'send')",[occurrenceIds.scheduled])
    await pool.query("UPDATE public.notification_deliveries SET status='failed' WHERE scheduled_occurrence_id=$1",[occurrenceIds.scheduled])
    const failedAnnouncement=await pool.query<{revision:number}>('SELECT revision FROM public.scheduled_message_occurrences WHERE id=$1',[occurrenceIds.scheduled])
    await expect(scheduledRpc('change_scheduled_occurrence',{
      p_actor:actorId,p_id:occurrenceIds.scheduled,p_revision:failedAnnouncement.rows[0]!.revision,p_field:'sendOn',p_value:firstMove,p_scope:'occurrence',
    })).rejects.toThrow('failed delivery')
  })
})
