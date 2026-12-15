import { proxyZoomApiRequest } from '../../../../../apps/api/server/zoom-api'
import { readProviderRecords } from '../../../../../apps/api/server/provider-records'
import { randomUUID } from 'node:crypto'
import { Pool } from 'pg'
import { withActor } from '@moc/backend/database'
import { requireWorkspacePermission } from '../../../../../apps/api/server/workspace-access'
import { operations } from '../../../../../apps/api/server/platform/streams'
import { createZoomProxyHandler } from '../../../../../apps/api/server/routes/zoom-proxy'
import { platformFailure } from '../../../../../apps/api/server/platform/errors'
import { saveIntegrationConnection } from '../../../../../apps/api/server/integration-oauth-store'
import { createMocClient } from '@moc/sdk'
import type { ApiResponse } from '../../../../../apps/api/server/http'
import type { ZoomProviderMeeting } from '@moc/types/streams/zoom'

export const databaseUrl=process.env.MOC_ZOOM_DATABASE_URL ?? process.env.MOC_TEST_DATABASE_URL
export const fixture={ workspaceId:randomUUID(),userId:randomUUID(),generation:'',remote:new Map<number,ZoomProviderMeeting>(),nextId:93000000001,failDetails:0,partialPost:false,rejectPost:false,unknownPost:false,loseInsertAck:false,failRecoveryRead:false,definiteInsertReject:false,calls:[] as Array<{path:string;method:string;body:Record<string,unknown>|null}>,detailHook:null as (()=>Promise<void>)|null }
export const pool=databaseUrl?new Pool({connectionString:databaseUrl}):null
const proxy=createZoomProxyHandler({authenticate:async()=>({userId:fixture.userId,email:null}),authorize:requireWorkspacePermission,proxyRequest:proxyZoomApiRequest,rateLimit:async()=>true,readRecords:readProviderRecords})

async function operation(name:string,input:unknown):Promise<unknown> {
    const op=operations[name]
    if(!op) throw new Error(`Unexpected operation ${name}`)
    return withActor({userId:fixture.userId,workspaceId:fixture.workspaceId,role:'moc_app'},async db=>{
        if(op.permission==='authenticated'||op.permission==='public') throw new Error('Unexpected public operation')
        await requireWorkspacePermission(fixture.userId,fixture.workspaceId,op.permission,async(sql,values)=>(await db.query(sql,[...values])).rows)
        return op.run({db,userId:fixture.userId,workspaceId:fixture.workspaceId},input)
    })
}

const fetchImpl:typeof fetch=async(input,options)=>{
    const url=new URL(String(input),'https://zoom-fixture.test')
    const headers=new Headers(options?.headers)
    if(url.pathname==='/api/auth/get-session') return Response.json({session:{id:'fixture-session',userId:fixture.userId,expiresAt:'2099-01-01'},user:{id:fixture.userId,email:'zoom@example.test'}})
    if(url.pathname==='/api/platform/streams') {
        const {operation:name,input:body}=JSON.parse(String(options?.body)) as {operation:string;input:Record<string,unknown>}
        try {
            if(name==='insertZoomMeeting'&&fixture.definiteInsertReject) return Response.json({error:{code:'invalid_input',message:'Definitive pre-commit rejection'}},{status:400})
            if(name==='getZoomMeeting'&&fixture.failRecoveryRead) return Response.json({error:{code:'unavailable',message:'Read unavailable'}},{status:503})
            const result=await operation(name,body)
            if(name==='insertZoomMeeting'&&fixture.loseInsertAck) {fixture.loseInsertAck=false;return Response.json({error:{code:'unavailable',message:'Insert acknowledgement lost'}},{status:503})}
            return Response.json(JSON.parse(JSON.stringify(result??null)))
        } catch(error) { const failure=platformFailure(error);return Response.json({error:{code:failure.code,message:failure.message}},{status:failure.status}) }
    }
    if(url.pathname.startsWith('/api/zoom/v2/')) {
        if(options?.method==='POST'&&fixture.rejectPost) return Response.json({code:'forbidden',error:'Workspace may not create meetings'},{status:403})
        let status=200;let content:string|Uint8Array|undefined
        const response={statusCode:200,status(code:number){status=code;this.statusCode=code;return this},json(value:unknown){content=JSON.stringify(value)},end(value?:string|Uint8Array){content=value;status=this.statusCode},setHeader(){}} satisfies ApiResponse & {statusCode:number;end:(body?:string|Uint8Array)=>void}
        await proxy({method:options?.method??'GET',url:url.pathname+url.search,headers:Object.fromEntries(headers),body:options?.body},response)
        return new Response(status===204?null:content??null,{status,headers:{'Content-Type':'application/json'}})
    }
    throw new Error(`Unexpected fixture HTTP ${url}`)
}
export const fixtureMoc=createMocClient('',{fetchImpl})

export const providerFetch:typeof fetch=async(input,options)=>{
    const url=new URL(String(input));if(url.origin!=='https://api.zoom.us') throw new Error(`Unexpected external request ${url.origin}`)
    const method=options?.method??'GET';const path=url.pathname.replace('/v2','')
    const raw=options?.body?new TextDecoder().decode(options.body as ArrayBuffer):null
    const body=raw?JSON.parse(raw) as Record<string,unknown>:null
    fixture.calls.push({path,method,body})
    if(path==='/users/me/meetings'&&method==='GET') return Response.json({meetings:[...fixture.remote.values()].map(row=>({id:row.id,type:row.type,topic:row.topic,agenda:row.agenda?.slice(0,250),start_time:row.start_time,duration:row.duration,timezone:row.timezone,created_at:(row as ZoomProviderMeeting&{created_at?:string}).created_at}))})
    if(path==='/users/me/meetings'&&method==='POST') {
        const id=fixture.nextId++;const created={...body,id,join_url:`https://zoom.example.test/j/${id}`,password:'canonical-pass',settings:{waiting_room:false,mute_upon_entry:false,continuous_meeting_chat:{enable:true}},start_url:'https://zoom.example.test/host-secret',created_at:new Date().toISOString()} as unknown as ZoomProviderMeeting
        fixture.remote.set(id,created)
        if(fixture.unknownPost) return Response.json({error:'Unknown accepted outcome'},{status:504})
        return Response.json(fixture.partialPost?{id,join_url:created.join_url}:created)
    }
    const id=Number(path.split('/').at(-1));const current=fixture.remote.get(id)
    if(!current) return Response.json({code:3001,message:'Meeting does not exist'},{status:404})
    if(method==='GET') {
        if(fixture.detailHook){const hook=fixture.detailHook;fixture.detailHook=null;await hook()}
        if(fixture.failDetails>0){fixture.failDetails--;return Response.json({message:'Detail temporarily unavailable'},{status:503})}
        return Response.json(current)
    }
    if(method==='PATCH'){fixture.remote.set(id,{...current,...body} as ZoomProviderMeeting);return new Response(null,{status:204})}
    if(method==='DELETE'){fixture.remote.delete(id);return new Response(null,{status:204})}
    throw new Error(`Unexpected provider operation ${method} ${path}`)
}

export async function setupFixture():Promise<void> {
    if(!pool) throw new Error('Local PG database is required')
    process.env.DATABASE_URL=databaseUrl
    const {workspaceId,userId}=fixture
    await pool.query('INSERT INTO moc_auth."user"(id,name,email) VALUES($1,$2,$3)',[userId,'Zoom repair',`${userId}@example.test`])
    await pool.query('INSERT INTO public.users(id,name,surname,email) VALUES($1,$2,$3,$4)',[userId,'Zoom','Repair',`${userId}@example.test`])
    await pool.query('INSERT INTO public.workspaces(id,name,slug) VALUES($1,$2,$3)',[workspaceId,`Zoom repair ${workspaceId}`,`zoom-repair-${workspaceId}`])
    await pool.query("INSERT INTO public.workspace_users(workspace_id,user_id,role_id) SELECT $1,$2,id FROM public.roles WHERE name='admin'",[workspaceId,userId])
    await saveIntegrationConnection(workspaceId,{provider:'zoom',connection:{zoomUserId:'repair-zoom-user',email:'zoom@example.test',displayName:'Zoom repair',connectedBy:userId}},{accessToken:'fixture-access',refreshToken:'fixture-refresh',tokenExpiresAt:'2099-01-01T00:00:00Z'})
    const result=await operation('getZoomConnection',null) as {generation:string};fixture.generation=result.generation
}
export async function resetFixture():Promise<void> {
    if(!pool)return
    await pool.query('DELETE FROM public.zoom_meetings WHERE workspace_id=$1',[fixture.workspaceId])
    await pool.query('DELETE FROM public.provider_create_attempts WHERE workspace_id=$1',[fixture.workspaceId])
    fixture.remote.clear();fixture.calls=[];fixture.failDetails=0;fixture.partialPost=false;fixture.rejectPost=false;fixture.unknownPost=false;fixture.loseInsertAck=false;fixture.failRecoveryRead=false;fixture.definiteInsertReject=false;fixture.detailHook=null
}
export async function cleanupFixture():Promise<void> {
    if(!pool)return
    await pool.query('DELETE FROM public.workspaces WHERE id=$1',[fixture.workspaceId])
    await pool.query('DELETE FROM public.users WHERE id=$1',[fixture.userId]);await pool.query('DELETE FROM moc_auth."user" WHERE id=$1',[fixture.userId]);await pool.end()
}
export { operation as runPlatform }
