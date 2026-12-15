import { randomUUID } from 'node:crypto'
import { Pool } from 'pg'
import { withActor } from '@moc/backend/database'
import { createMocClient } from '@moc/sdk'
import { operations } from '../../../../../apps/api/server/platform/streams'
import { platformFailure } from '../../../../../apps/api/server/platform/errors'
import { requireWorkspacePermission } from '../../../../../apps/api/server/workspace-access'
import { proxyYouTubeApiRequest } from '../../../../../apps/api/server/youtube-api'
import { createYouTubeProxyHandler } from '../../../../../apps/api/server/routes/youtube-proxy'
import { saveIntegrationConnection } from '../../../../../apps/api/server/integration-oauth-store'
import type { ApiResponse } from '../../../../../apps/api/server/http'
import type { YouTubeBroadcastSyncRow } from '@moc/utils/youtube-broadcast'
import type { YouTubeVideo } from '@moc/types/streams/youtube'
export const databaseUrl=process.env.MOC_YOUTUBE_DATABASE_URL??process.env.MOC_TEST_DATABASE_URL
export const pool=databaseUrl?new Pool({connectionString:databaseUrl}):null
export const fixture={workspaceId:randomUUID(),otherWorkspaceId:randomUUID(),userId:randomUUID(),viewerId:randomUUID(),otherUserId:randomUUID(),editorId:randomUUID(),editorRoleId:randomUUID(),actorId:'',generation:'',broadcasts:new Map<string,YouTubeBroadcastSyncRow&{etag:string}>(),videos:new Map<string,YouTubeVideo>(),ingestions:new Map<string,{id:string;cdn:{ingestionInfo:{streamName:string;ingestionAddress:string}}}>(),memberships:new Map<string,string>(),calls:[] as Array<{path:string;method:string;body:Record<string,unknown>|null;match:string|null}>,unknownPost:'',metadataFailure:false,loseInsertAck:false,failReads:false,rejectInsert:false,beforeVideoPut:null as (()=>Promise<void>)|null,beforeBroadcastRead:null as (()=>Promise<void>)|null,next:0}
const proxy=createYouTubeProxyHandler({authenticate:async()=>({userId:fixture.actorId,email:null}),authorize:requireWorkspacePermission,proxyRequest:proxyYouTubeApiRequest,rateLimit:async()=>true})
export async function runPlatform(name:string,input:unknown,actorId=fixture.actorId,workspaceId=fixture.workspaceId):Promise<unknown>{
 const op=operations[name]
 return withActor({userId:actorId,workspaceId,role:'moc_app'},async db=>{if(op.permission==='authenticated'||op.permission==='public')throw new Error('Unexpected permission');await requireWorkspacePermission(actorId,workspaceId,op.permission,async(sql,values)=>(await db.query(sql,[...values])).rows);return op.run({db,userId:actorId,workspaceId},input)})
}
const fetchImpl:typeof fetch=async(input,options)=>{
 const url=new URL(String(input),'https://youtube-fixture.test');const headers=new Headers(options?.headers)
 if(url.pathname==='/api/auth/get-session')return Response.json({user:{id:fixture.actorId,email:'fixture@example.test'},session:{id:'fixture',userId:fixture.actorId,expiresAt:'2099-01-01'}})
 if(url.pathname==='/api/platform/streams'){
  const {operation:name,input:body}=JSON.parse(String(options?.body)) as {operation:string;input:Record<string,unknown>}
  try{if(name==='insertStream'&&fixture.rejectInsert)return Response.json({error:{code:'invalid_input',message:'Definite rejection'}},{status:400});if(name==='get'&&fixture.failReads)return Response.json({error:{message:'Read unavailable'}},{status:503});const result=await runPlatform(name,body,fixture.actorId,headers.get('X-MOC-Workspace')??fixture.workspaceId);if(name==='insertStream'&&fixture.loseInsertAck){fixture.loseInsertAck=false;return Response.json({error:{message:'Acknowledgement lost'}},{status:503})}return Response.json(JSON.parse(JSON.stringify(result??null)))}catch(error){const failure=platformFailure(error);return Response.json({error:{code:failure.code,message:failure.message}},{status:failure.status})}
 }
 if(url.pathname.startsWith('/api/youtube/v3/')){
  let status=200,content:string|Uint8Array|undefined
  const response={statusCode:200,status(code:number){status=code;this.statusCode=code;return this},json(value:unknown){content=JSON.stringify(value)},end(value?:string|Uint8Array){content=value;status=this.statusCode},setHeader(){}} satisfies ApiResponse&{statusCode:number;end:(body?:string|Uint8Array)=>void}
  await proxy({method:options?.method??'GET',url:url.pathname+url.search,headers:Object.fromEntries(headers),body:options?.body},response)
  return new Response(status===204?null:content??null,{status,headers:{'Content-Type':'application/json'}})
 }
 throw new Error(`Unexpected local HTTP ${url}`)
}
export const fixtureMoc=createMocClient('',{fetchImpl})
export function seedBroadcast(id='external',binding='ingestion-a'):void{
 fixture.broadcasts.set(id,{id,etag:'broadcast-v1',snippet:{title:'External title',description:'Provider description',scheduledStartTime:'2099-01-01T12:00:00Z'},status:{privacyStatus:'unlisted',lifeCycleStatus:'ready'},contentDetails:{boundStreamId:binding,enableDvr:true,enableEmbed:true,enableAutoStart:false,enableAutoStop:true,latencyPreference:'normal'}})
 fixture.videos.set(id,{id,etag:'video-v1',snippet:{title:'External title',description:'Provider description',categoryId:'22',tags:['provider-tag']}})
 if(binding)fixture.ingestions.set(binding,{id:binding,cdn:{ingestionInfo:{streamName:`secret-${binding}`,ingestionAddress:`rtmp://${binding}`}}})
}
export const providerFetch:typeof fetch=async(input,options)=>{
 const url=new URL(String(input));if(url.origin!=='https://www.googleapis.com')throw new Error(`Unexpected external HTTP ${url}`)
 const path=url.pathname.replace('/youtube/v3',''),method=options?.method??'GET',match=new Headers(options?.headers).get('If-Match')
 const body=options?.body?JSON.parse(new TextDecoder().decode(options.body as ArrayBuffer)) as Record<string,unknown>:null
 fixture.calls.push({path:url.pathname+url.search,method,body,match})
 if(path==='/channels')return Response.json({items:[{id:'fixture-channel'}]})
 if(path==='/playlists')return Response.json(url.searchParams.has('pageToken')?{items:[{id:'playlist-51',snippet:{title:'Last playlist'},contentDetails:{itemCount:1}}]}:{items:Array.from({length:50},(_,index)=>({id:`playlist-${index}`,snippet:{title:`Playlist ${index}`},contentDetails:{itemCount:0}})),nextPageToken:'page-two'})
 if(path==='/playlistItems'){
  const playlist=url.searchParams.get('playlistId')??'',video=url.searchParams.get('videoId')??''
  if(method==='GET')return Response.json({items:[...fixture.memberships].filter(([id,memberPlaylist])=>memberPlaylist===playlist&&(!video||id===video)).map(([id])=>({id:`item-${id}`,contentDetails:{videoId:id}}))})
  if(method==='POST'){const snippet=body?.snippet as {playlistId:string;resourceId:{videoId:string}};fixture.memberships.set(snippet.resourceId.videoId,snippet.playlistId);return Response.json({id:'inserted-item'})}
  if(method==='DELETE'){for(const id of fixture.memberships.keys())if(`item-${id}`===url.searchParams.get('id'))fixture.memberships.delete(id);return new Response(null,{status:204})}
 }
 if(path==='/videos'){
  const id=String(body?.id??url.searchParams.get('id'))
  if(method==='GET')return Response.json({items:id.split(',').flatMap(key=>fixture.videos.has(key)?[fixture.videos.get(key)]:[])})
  if(fixture.beforeVideoPut){const hook=fixture.beforeVideoPut;fixture.beforeVideoPut=null;await hook()}
  if(match!==fixture.videos.get(id)?.etag)return Response.json({error:'Metadata changed'},{status:412})
  if(fixture.metadataFailure)return Response.json({error:'Metadata unavailable'},{status:503})
  const updated={id,etag:'video-v2',snippet:body?.snippet} as YouTubeVideo;fixture.videos.set(id,updated);return Response.json(updated)
 }
 if(path==='/liveStreams'){
  if(method==='POST'){const id=`ingestion-${++fixture.next}`;fixture.ingestions.set(id,{id,cdn:{ingestionInfo:{streamName:`secret-${id}`,ingestionAddress:`rtmp://${id}`}}});return fixture.unknownPost==='ingestion'?Response.json({error:'Unknown accepted outcome'},{status:504}):Response.json(fixture.ingestions.get(id))}
  if(method==='DELETE'){fixture.ingestions.delete(url.searchParams.get('id')!);return new Response(null,{status:204})}
  return Response.json({items:(url.searchParams.get('id')??'').split(',').flatMap(id=>fixture.ingestions.has(id)?[fixture.ingestions.get(id)]:[])})
 }
 if(path==='/liveBroadcasts/bind'){const id=url.searchParams.get('id')!,current=fixture.broadcasts.get(id)!;current.contentDetails={...current.contentDetails,boundStreamId:url.searchParams.get('streamId')!};return Response.json(current)}
 if(path==='/liveBroadcasts'){
  if(method==='POST'){const id=`broadcast-${++fixture.next}`;seedBroadcast(id,'');const base=fixture.broadcasts.get(id)!;const current={...base,...body,id,snippet:{...base.snippet,...(body?.snippet as object),publishedAt:new Date().toISOString()},status:{...base.status,...(body?.status as object)}} as YouTubeBroadcastSyncRow&{etag:string};fixture.broadcasts.set(id,current);return fixture.unknownPost==='broadcast'?Response.json({error:'Unknown accepted outcome'},{status:504}):Response.json(current)}
  const id=String(body?.id??url.searchParams.get('id')),current=fixture.broadcasts.get(id)
  if(method==='DELETE'){fixture.broadcasts.delete(id);return new Response(null,{status:204})}
  if(method==='PUT'){if(match!==current?.etag)return Response.json({error:'Broadcast changed'},{status:412});const updated={...current,...body} as YouTubeBroadcastSyncRow&{etag:string};fixture.broadcasts.set(id,updated);return Response.json(updated)}
  if(fixture.beforeBroadcastRead){const hook=fixture.beforeBroadcastRead;fixture.beforeBroadcastRead=null;await hook()}
  return Response.json({items:url.searchParams.has('broadcastStatus')?(url.searchParams.get('broadcastStatus')==='upcoming'?[...fixture.broadcasts.values()]:[]):(url.searchParams.get('id')??'').split(',').flatMap(key=>fixture.broadcasts.has(key)?[fixture.broadcasts.get(key)]:[])})
 }
 throw new Error(`Unexpected provider HTTP ${method} ${url}`)
}
export async function setupFixture():Promise<void>{
 if(!pool)throw new Error('Local PG required');process.env.DATABASE_URL=databaseUrl;fixture.actorId=fixture.userId
 for(const id of [fixture.userId,fixture.viewerId,fixture.otherUserId,fixture.editorId]){await pool.query('INSERT INTO moc_auth."user"(id,name,email)VALUES($1,$2,$3)',[id,'YT repair',`${id}@example.test`]);await pool.query('INSERT INTO public.users(id,name,surname,email)VALUES($1,$2,$3,$4)',[id,'YT','Repair',`${id}@example.test`])}
 for(const id of [fixture.workspaceId,fixture.otherWorkspaceId])await pool.query('INSERT INTO public.workspaces(id,name,slug)VALUES($1,$2,$3)',[id,`YT ${id}`,`yt-${id}`])
 for(const [user,workspace,role] of [[fixture.userId,fixture.workspaceId,'admin'],[fixture.viewerId,fixture.workspaceId,'viewer'],[fixture.otherUserId,fixture.workspaceId,'admin'],[fixture.userId,fixture.otherWorkspaceId,'admin']])await pool.query('INSERT INTO public.workspace_users(workspace_id,user_id,role_id)SELECT $1,$2,id FROM public.roles WHERE name=$3',[workspace,user,role])
 await pool.query("INSERT INTO public.roles(id,name,can_read,can_create,can_update,can_delete,can_manage_roles) VALUES($1,$2,true,false,true,false,false)",[fixture.editorRoleId,`yt-editor-${fixture.editorRoleId}`])
 await pool.query('INSERT INTO public.workspace_users(workspace_id,user_id,role_id)VALUES($1,$2,$3)',[fixture.workspaceId,fixture.editorId,fixture.editorRoleId])
 await saveIntegrationConnection(fixture.workspaceId,{provider:'youtube',connection:{channelId:'fixture-channel',channelTitle:'YT repair',connectedBy:fixture.userId}},{accessToken:'fixture-access-secret',refreshToken:'fixture-refresh-secret',tokenExpiresAt:'2099-01-01T00:00:00Z'})
 fixture.generation=(await runPlatform('getYouTubeConnection',{} ) as {generation:string}).generation
}
export async function resetFixture():Promise<void>{
 if(!pool)return;await pool.query('DELETE FROM public.streams WHERE workspace_id=$1',[fixture.workspaceId]);await pool.query('DELETE FROM public.provider_create_attempts WHERE workspace_id=$1',[fixture.workspaceId]);fixture.actorId=fixture.userId;fixture.broadcasts.clear();fixture.videos.clear();fixture.ingestions.clear();fixture.memberships.clear();fixture.calls=[];fixture.unknownPost='';fixture.metadataFailure=false;fixture.loseInsertAck=false;fixture.failReads=false;fixture.rejectInsert=false;fixture.beforeVideoPut=null;fixture.beforeBroadcastRead=null
}
export async function cleanupFixture(): Promise<void> {
    if (!pool) return
    await pool.query('DELETE FROM public.workspaces WHERE id=ANY($1::uuid[])', [[fixture.workspaceId, fixture.otherWorkspaceId]])
    for (const id of [fixture.userId, fixture.viewerId, fixture.otherUserId, fixture.editorId]) {
        await pool.query('DELETE FROM public.users WHERE id=$1', [id])
        await pool.query('DELETE FROM moc_auth."user" WHERE id=$1', [id])
    }
    await pool.query('DELETE FROM public.roles WHERE id=$1', [fixture.editorRoleId])
    await pool.end()
}
