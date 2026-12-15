import { randomUUID } from 'node:crypto'
import { afterAll,beforeAll,beforeEach,describe,expect,test,vi } from 'vitest'
import { withActor } from '@moc/backend/database'
import type { Stream } from '@moc/types/streams/stream'
import { cleanupFixture,databaseUrl,fixture,fixtureMoc,pool,providerFetch,resetFixture,runPlatform,seedBroadcast,setupFixture } from './youtube-canonical-fixture'
import { registerProviderNotificationRoutes, withTelegramCapture } from './provider-notification-fixture'
import { announceStreamCreated } from '../../../../../apps/api/server/notifications/created-announcement'
import { processOutboxEvent } from '../../../../../apps/api/server/notifications/outbox'
vi.doMock('../../../../../apps/console/src/lib/moc-client',()=>({moc:fixtureMoc}))
vi.doMock('../../../../../apps/console/src/data/notify-event',()=>({notifyStreamCreated:vi.fn(async()=>undefined),notifyStreamUpdated:vi.fn(async()=>undefined)}))
const { createStream,updateStream }=await import('../../../../../apps/console/src/data/mutate-streams')
const { syncStreamsFromYouTube }=await import('../../../../../apps/console/src/data/youtube-broadcast-sync')
const { createProviderCreateAttempt,prepareProviderCreateAttempt,checkpointProviderCreateAttempt,ProviderCreateOutcomeError }=await import('../../../../../apps/console/src/data/provider-create-attempt')
const { dismissProviderCreation,fetchPendingProviderCreations,retryProviderCreation }=await import('../../../../../apps/console/src/data/retry-provider-creation')
const { syncWorkspaceYouTubeBroadcasts }=await import('../../../../../apps/api/server/streams/youtube-broadcast-sync')
const { youTubeSyncStore }=await import('../../../../../apps/api/server/streams/youtube-sync-store')
const { fetchChannelPlaylists }=await import('../../../../../apps/console/src/lib/youtube-api')
const nativeFetch=globalThis.fetch
const suite=databaseUrl?describe:describe.skip
const params={title:'Created title',description:'Created description',privacyStatus:'unlisted' as const,isForKids:false,scheduledStartTime:null,categoryId:'24',tags:['desired-tag'],latencyPreference:'normal' as const,enableDvr:true,enableEmbed:true,enableAutoStart:false,enableAutoStop:true,playlistId:null,thumbnail:null}
function posts(path:string):number{return fixture.calls.filter(call=>call.method==='POST'&&call.path.split('?')[0].endsWith(path)).length}
async function list():Promise<Stream[]>{return fixtureMoc.streams.listStreams(fixture.workspaceId)}
suite('YouTube canonical source, role API, provider boundary and PostgreSQL',()=>{
 beforeAll(async()=>{await setupFixture();globalThis.fetch=providerFetch})
 beforeEach(resetFixture)
 afterAll(async()=>{globalThis.fetch=nativeFetch;await cleanupFixture()})
 test('adopts category, provider tags, playlist on later page and actual bound encoder credentials',async()=>{
  seedBroadcast();fixture.memberships.set('external','playlist-51')
  const [saved]=await syncStreamsFromYouTube(fixture.workspaceId)
  expect(saved).toMatchObject({categoryId:'22',tags:['provider-tag'],playlistId:'playlist-51',youtubeStreamId:'ingestion-a',streamKey:'secret-ingestion-a',ingestionUrl:'rtmp://ingestion-a'})
  expect(await fetchChannelPlaylists(fixture.workspaceId)).toHaveLength(51)
  expect(fixture.calls.some(call=>call.path.includes('pageToken=page-two'))).toBe(true)
 })
 test('hydrates a worker batch with one membership page for each short playlist',async()=>{
  for(let index=0;index<12;index++)seedBroadcast(`external-${index}`)
  fixture.memberships.set('external-0','playlist-51')
  const connection={workspaceId:fixture.workspaceId,connectedBy:fixture.userId,channelId:'fixture-channel',generation:fixture.generation}
  const result=await syncWorkspaceYouTubeBroadcasts(connection,{...youTubeSyncStore,announceStream:async()=>undefined})
  expect(result.adopted).toBe(12)
  expect(fixture.calls.filter(call=>call.path.includes('/playlistItems?'))).toHaveLength(51)
  const saved=await list()
  expect(saved).toHaveLength(12)
  expect(saved.find(row=>row.youtubeBroadcastId==='external-0')).toMatchObject({categoryId:'22',tags:['provider-tag'],playlistId:'playlist-51',streamKey:'secret-ingestion-a'})
  expect(saved.find(row=>row.youtubeBroadcastId==='external-11')?.playlistId).toBeNull()
 })
 test('worker adoption shares canonical hydration and sparse reconciliation preserves metadata',async()=>{
  seedBroadcast();fixture.memberships.set('external','playlist-51')
  const connection={workspaceId:fixture.workspaceId,connectedBy:fixture.userId,channelId:'fixture-channel',generation:fixture.generation}
  await syncWorkspaceYouTubeBroadcasts(connection,{...youTubeSyncStore,announceStream:async()=>undefined})
  expect((await list())[0]).toMatchObject({categoryId:'22',tags:['provider-tag'],playlistId:'playlist-51',streamKey:'secret-ingestion-a'})
  fixture.broadcasts.get('external')!.contentDetails={boundStreamId:'ingestion-a'}
  await syncWorkspaceYouTubeBroadcasts(connection,{...youTubeSyncStore,announceStream:async()=>undefined})
  expect((await list())[0]).toMatchObject({enableDvr:true,enableEmbed:true,categoryId:'22',tags:['provider-tag'],playlistId:'playlist-51',streamKey:'secret-ingestion-a'})
 })
 test('a binding change adopts new credentials while a sparse direct upsert invalidates the old pair',async()=>{
  seedBroadcast();const [original]=await syncStreamsFromYouTube(fixture.workspaceId)
  seedBroadcast('external','ingestion-b');expect((await syncStreamsFromYouTube(fixture.workspaceId))[0]).toMatchObject({youtubeStreamId:'ingestion-b',streamKey:'secret-ingestion-b',ingestionUrl:'rtmp://ingestion-b'})
  const current=(await list())[0]
  await runPlatform('upsertStreams',{records:[{youtube_broadcast_id:'external',youtube_stream_id:'ingestion-c',title:original.title,expected_updated_at:current.updatedAt}],generation:fixture.generation})
  expect((await list())[0]).toMatchObject({youtubeStreamId:'ingestion-c',streamKey:null,ingestionUrl:null,categoryId:'22',tags:['provider-tag']})
 })
 test('metadata deltas retain a concurrent untouched video title and use If-Match',async()=>{
  seedBroadcast();const [original]=await syncStreamsFromYouTube(fixture.workspaceId)
  fixture.videos.get('external')!.snippet.title='Concurrent provider title'
  await updateStream(original,{tags:['edited-tag']})
  expect(fixture.videos.get('external')!.snippet).toMatchObject({title:'Concurrent provider title',categoryId:'22',tags:['edited-tag']})
  expect(fixture.calls.find(call=>call.method==='PUT'&&call.path.includes('/videos'))?.match).toBe('video-v1')
  expect((await list())[0].tags).toEqual(['edited-tag'])
 })
 test('a video metadata version race rejects without a stale PUT or local metadata write',async()=>{
  seedBroadcast();const [original]=await syncStreamsFromYouTube(fixture.workspaceId)
  fixture.beforeVideoPut=async()=>{const video=fixture.videos.get('external')!;video.etag='video-concurrent';video.snippet.title='Title from another session'}
  await expect(updateStream(original,{tags:['stale-tag']})).rejects.toMatchObject({status:409,code:'conflict'})
  expect(fixture.videos.get('external')!.snippet).toMatchObject({title:'Title from another session',tags:['provider-tag']})
  expect((await list())[0].tags).toEqual(['provider-tag'])
 })
 test('null category edits reject before external mutation or local changes',async()=>{
  seedBroadcast();const [original]=await syncStreamsFromYouTube(fixture.workspaceId);fixture.calls=[]
  await expect(updateStream(original,{title:'Not applied',categoryId:null})).rejects.toThrow('YouTube requires a category')
  expect(fixture.calls).toEqual([]);expect((await list())[0]).toMatchObject({title:original.title,categoryId:'22'})
 })
 test('metadata failure persists canonical defaults and retry intent across reload, then clears on edit success',async()=>{
  fixture.metadataFailure=true
  const created=await createStream(params,fixture.workspaceId)
  expect(created.reconciliationWarning).toContain('metadata could not be confirmed')
  const [reloaded]=await list()
  expect(reloaded).toMatchObject({categoryId:'22',tags:['provider-tag'],pendingMetadata:{categoryId:'24',tags:['desired-tag']}})
  expect(reloaded.scheduledStartTime).toBeTruthy();expect(reloaded.scheduledStartTime).toBe(fixture.broadcasts.get(reloaded.youtubeBroadcastId)!.snippet.scheduledStartTime)
  fixture.metadataFailure=false
  await updateStream(reloaded,{categoryId:'24',tags:['desired-tag']})
  expect((await list())[0]).toMatchObject({categoryId:'24',tags:['desired-tag'],pendingMetadata:null})
  expect(posts('/liveBroadcasts')).toBe(1)
 })
 test('a dispatcher can claim the selected destination after commit despite missing acknowledgement, readback and form state',async()=>{
  const { selected, fallback } = await registerProviderNotificationRoutes(pool!, fixture.workspaceId, 'stream.created')
  fixture.loseInsertAck=true;fixture.failReads=true;const attempt=createProviderCreateAttempt()
  await expect(createStream({...params,createAttempt:attempt,notifyDestinations:[selected, selected]},fixture.workspaceId)).rejects.toMatchObject({name:'ProviderCreateOutcomeError',attempt:{stage:'persisting',remoteIds:{broadcastId:expect.any(String)}}})
  expect(posts('/liveBroadcasts')).toBe(1);expect(posts('/liveStreams')).toBe(1);expect(fixture.calls.some(call=>call.method==='DELETE')).toBe(false)
  expect((await pool!.query('SELECT id FROM public.streams WHERE workspace_id=$1',[fixture.workspaceId])).rows).toHaveLength(1)
  await withTelegramCapture(async deliveries => {
   const key = 'stream.created:' + attempt.localId
   expect(await processOutboxEvent(key)).toMatchObject({ dispatched: 1 })
   fixture.failReads=false
   const [pending]=await fetchPendingProviderCreations(fixture.workspaceId)
   const replay=await retryProviderCreation(pending)
   if(replay.provider!=='youtube')throw new Error('Expected a stream')
   const saved = replay.stream
   expect(saved.id).toBe(attempt.localId);expect(posts('/liveBroadcasts')).toBe(1);expect(posts('/liveStreams')).toBe(1);expect(await list()).toHaveLength(1)
   expect(await announceStreamCreated({ workspaceId: fixture.workspaceId, streamId: saved.id, title: saved.title, streamUrl: saved.streamUrl, scheduledStartTime: saved.scheduledStartTime, destinations: [fallback], telegramActor: { source: 'unknown' } })).toMatchObject({ attempted: 0 })
   const outbox = await pool!.query('SELECT payload FROM public.notification_outbox WHERE event_key=$1', [key])
   expect(outbox.rows).toMatchObject([{ payload: { destinations: [selected] } }])
   expect(deliveries).toEqual([selected])
  })
 })
 test('creation rejects malformed and foreign destinations before sending a provider request', async () => {
  const { selected } = await registerProviderNotificationRoutes(pool!, fixture.otherWorkspaceId, 'stream.created')
  const attempt = createProviderCreateAttempt()
  await expect(createStream({ ...params, createAttempt: attempt, notifyDestinations: [{ ...selected, threadId: -1 }] }, fixture.workspaceId)).rejects.toMatchObject({ status: 400 })
  await expect(createStream({ ...params, createAttempt: attempt, notifyDestinations: [selected] }, fixture.workspaceId)).rejects.toMatchObject({ status: 400, message: 'Choose active Telegram groups and open topics from this workspace' })
  expect(fixture.calls).toEqual([])
  expect((await pool!.query('SELECT id FROM public.notification_outbox WHERE workspace_id=$1 AND entity_id=$2', [fixture.workspaceId, attempt.localId])).rows).toEqual([])
 })
 test('worker adoption leaves a known Console broadcast for its receipt and adopts unrelated broadcasts', async () => {
  const { selected, fallback } = await registerProviderNotificationRoutes(pool!, fixture.workspaceId, 'stream.created')
  seedBroadcast()
  fixture.beforeVideoPut = async () => {
   const connection = { workspaceId: fixture.workspaceId, connectedBy: fixture.userId, channelId: 'fixture-channel', generation: fixture.generation }
   const result = await syncWorkspaceYouTubeBroadcasts(connection, { ...youTubeSyncStore, announceStream: async () => undefined })
   expect(result.adopted).toBe(1)
   expect((await list()).map(row => row.youtubeBroadcastId)).toEqual(['external'])
  }
  const { stream } = await createStream({ ...params, notifyDestinations: [selected] }, fixture.workspaceId)
  const adopted = (await list()).find(row => row.youtubeBroadcastId === 'external')
  expect(adopted?.id).toBeTruthy()
  await withTelegramCapture(async deliveries => {
   expect(await processOutboxEvent('stream.created:' + stream.id)).toMatchObject({ dispatched: 1 })
   expect(await processOutboxEvent('stream.created:' + adopted!.id)).toMatchObject({ dispatched: 1 })
   expect(deliveries).toEqual([selected, fallback])
  })
 })
 test.each(['broadcast','ingestion'])('unknown accepted %s POST stays saved as unconfirmed and a retry finishes it without a duplicate broadcast',async resource=>{
  fixture.unknownPost=resource;const attempt=createProviderCreateAttempt();let failure:unknown
  try{await createStream({...params,createAttempt:attempt},fixture.workspaceId)}catch(error){failure=error}
  expect(failure).toBeInstanceOf(ProviderCreateOutcomeError)
  expect(failure).toMatchObject({message:resource==='broadcast'?"YouTube didn't respond. Retry checks YouTube before creating it again.":"YouTube didn't confirm the stream setup. Retry to finish it.",attempt:{stage:'unconfirmed'}})
  expect((await pool!.query('SELECT stage,draft FROM public.provider_create_attempts WHERE id=$1',[attempt.id])).rows[0]).toMatchObject({stage:'unconfirmed',draft:{title:'Created title',tags:['desired-tag']}})
  fixture.unknownPost=''
  const result=await createStream({...params,createAttempt:attempt},fixture.workspaceId)
  expect(result.stream.title).toBe('Created title');expect(attempt.stage).toBe('complete')
  expect(posts('/liveBroadcasts')).toBe(1);expect(posts('/liveStreams')).toBe(resource==='broadcast'?1:2);expect(fixture.calls.some(call=>call.method==='DELETE')).toBe(false)
  expect(await list()).toHaveLength(1);expect(fixture.broadcasts.size).toBe(1)
 })
 test('a different member finds an unconfirmed creation, retries it from its saved values and finishes it once',async()=>{
  fixture.unknownPost='broadcast';const attempt=createProviderCreateAttempt()
  await expect(createStream({...params,createAttempt:attempt},fixture.workspaceId)).rejects.toBeInstanceOf(ProviderCreateOutcomeError)
  fixture.unknownPost='';fixture.actorId=fixture.otherUserId
  const [pending]=await fetchPendingProviderCreations(fixture.workspaceId)
  expect(pending).toMatchObject({id:attempt.id,stage:'unconfirmed',createdBy:fixture.userId,createdByName:'YT Repair',draft:{title:'Created title'}})
  const result=await retryProviderCreation(pending)
  expect(result).toMatchObject({provider:'youtube',stream:{title:'Created title',createdBy:fixture.otherUserId},warning:null})
  expect(posts('/liveBroadcasts')).toBe(1);expect(fixture.broadcasts.size).toBe(1);expect(await list()).toHaveLength(1)
  expect(await fetchPendingProviderCreations(fixture.workspaceId)).toEqual([])
  expect((await pool!.query('SELECT stage FROM public.provider_create_attempts WHERE id=$1',[attempt.id])).rows[0]).toEqual({stage:'reviewed'})
 })
 test('a retry finds a broadcast Console already saved and closes the creation without a new record',async()=>{
  fixture.unknownPost='broadcast';const attempt=createProviderCreateAttempt()
  await expect(createStream({...params,createAttempt:attempt},fixture.workspaceId)).rejects.toBeInstanceOf(ProviderCreateOutcomeError)
  fixture.unknownPost='';const [adopted]=await syncStreamsFromYouTube(fixture.workspaceId)
  expect(await list()).toHaveLength(1)
  const [pending]=await fetchPendingProviderCreations(fixture.workspaceId)
  const result=await retryProviderCreation(pending)
  expect(result).toMatchObject({provider:'youtube',stream:{id:adopted.id}})
  expect(posts('/liveBroadcasts')).toBe(1);expect(await list()).toHaveLength(1)
  expect((await pool!.query('SELECT stage FROM public.provider_create_attempts WHERE id=$1',[attempt.id])).rows[0]).toEqual({stage:'reviewed'})
 })
 test('a definite precommit rejection and confirmed compensation keep the creation saved, and an edit starts a fresh one',async()=>{
  fixture.rejectInsert=true;const attempt=createProviderCreateAttempt()
  const previous={id:attempt.id,localId:attempt.localId}
  await expect(createStream({...params,createAttempt:attempt},fixture.workspaceId)).rejects.toMatchObject({status:400})
  expect(attempt).toMatchObject({stage:'ready',remoteIds:{},message:'Definite rejection'});expect(fixture.broadcasts.size).toBe(0);expect(fixture.ingestions.size).toBe(0)
  expect((await pool!.query('SELECT stage,message,draft FROM public.provider_create_attempts WHERE id=$1',[previous.id])).rows[0]).toMatchObject({stage:'ready',message:'Definite rejection',draft:{title:'Created title'}})
  fixture.rejectInsert=false;const edited={...params,title:'Edited after rejection'};await createStream({...edited,createAttempt:attempt},fixture.workspaceId)
  expect(attempt.id).not.toBe(previous.id);expect(attempt.localId).not.toBe(previous.localId);expect(attempt.stage).toBe('complete')
  const oldReceipt=(await pool!.query('SELECT stage,remote_ids FROM public.provider_create_attempts WHERE id=$1',[previous.id])).rows[0]
  expect(oldReceipt).toEqual({stage:'reviewed',remote_ids:{}})
  expect((await pool!.query('SELECT local_id,stage FROM public.provider_create_attempts WHERE id=$1',[attempt.id])).rows[0]).toEqual({local_id:attempt.localId,stage:'complete'})
  expect(await list()).toMatchObject([{title:'Edited after rejection'}]);expect(fixture.broadcasts.size).toBe(1);expect(fixture.ingestions.size).toBe(1)
  expect(posts('/liveBroadcasts')).toBe(2);expect(posts('/liveStreams')).toBe(2)
 })
 test('a rejected creation can be retried unchanged by any member',async()=>{
  fixture.rejectInsert=true;const attempt=createProviderCreateAttempt()
  await expect(createStream({...params,createAttempt:attempt},fixture.workspaceId)).rejects.toMatchObject({status:400})
  fixture.rejectInsert=false;fixture.actorId=fixture.otherUserId
  const [pending]=await fetchPendingProviderCreations(fixture.workspaceId)
  expect(pending).toMatchObject({id:attempt.id,stage:'ready',message:'Definite rejection'})
  await retryProviderCreation(pending)
  expect(await list()).toMatchObject([{title:'Created title'}]);expect(await fetchPendingProviderCreations(fixture.workspaceId)).toEqual([])
 })
 test('two tabs submitting the same saved creation converge on one broadcast',async()=>{
  const first=createProviderCreateAttempt();const second={...first,remoteIds:{}}
  const results=await Promise.allSettled([createStream({...params,createAttempt:first},fixture.workspaceId),createStream({...params,createAttempt:second},fixture.workspaceId)])
  expect(results.some(result=>result.status==='fulfilled')).toBe(true)
  expect(posts('/liveBroadcasts')).toBe(1);expect(fixture.broadcasts.size).toBe(1);expect(await list()).toHaveLength(1)
 })
 test('concurrent begins of one creation share a row and different creations never block each other',async()=>{
  const input={id:randomUUID(),localId:randomUUID(),provider:'youtube',generation:fixture.generation,fingerprint:'first-intent'}
  const [one,two]=await Promise.all([runPlatform('beginProviderCreateAttempt',input),runPlatform('beginProviderCreateAttempt',{...input,fingerprint:'other-intent'})]) as Array<{id:string;fingerprint:string;stage:string;revision:number}>
  expect(one).toEqual(two);expect(one).toMatchObject({id:input.id,stage:'ready',revision:1});expect(['first-intent','other-intent']).toContain(one.fingerprint)
  const other=await runPlatform('beginProviderCreateAttempt',{id:randomUUID(),localId:randomUUID(),provider:'youtube',generation:fixture.generation,fingerprint:'second-intent',draft:{title:'Second'}}) as {id:string;draft:{title:string}}
  expect(other.id).not.toBe(input.id);expect(other.draft).toEqual({title:'Second'})
  expect((await pool!.query("SELECT count(*)::int AS count FROM public.provider_create_attempts WHERE workspace_id=$1",[fixture.workspaceId])).rows[0]).toEqual({count:2})
 })
 test('a creation that never reported back becomes unconfirmed on its next open, and finished ones leave the list',async()=>{
  const completed=createProviderCreateAttempt()
  await createStream({...params,createAttempt:completed},fixture.workspaceId)
  expect(completed.stage).toBe('complete');expect(await fetchPendingProviderCreations(fixture.workspaceId)).toEqual([])
  const idle={id:randomUUID(),localId:randomUUID()}
  await pool!.query("INSERT INTO public.provider_create_attempts(id,local_id,workspace_id,created_by,provider,generation,fingerprint,stage,updated_at,draft) VALUES($1,$2,$3,$4,'youtube',$5,'abandoned-draft','ready',now()-interval '5 minutes','{\"title\":\"Abandoned\"}')",[idle.id,idle.localId,fixture.workspaceId,fixture.userId,fixture.generation])
  await pool!.query("UPDATE public.provider_create_attempts SET stage='creating',revision=revision+1,updated_at=now()-interval '5 minutes' WHERE id=$1",[idle.id])
  const reopened=await runPlatform('beginProviderCreateAttempt',{...idle,provider:'youtube',generation:fixture.generation,fingerprint:'abandoned-draft'}) as {id:string;stage:string;message:string}
  expect(reopened).toMatchObject({id:idle.id,stage:'unconfirmed',message:"The earlier request didn't finish."})
  expect(await fetchPendingProviderCreations(fixture.workspaceId)).toMatchObject([{id:idle.id,stage:'unconfirmed',draft:{title:'Abandoned'}}])
 })
 test('the saved creations list is visible to members who can create, workspace-scoped, and dismissable by any of them',async()=>{
  expect(await fixtureMoc.streams.listProviderCreateAttempts(fixture.workspaceId)).toEqual([])
  const attempt=createProviderCreateAttempt()
  await prepareProviderCreateAttempt(attempt,'youtube',fixture.workspaceId,fixture.generation,'lookup-fingerprint',[],{title:'Listed'})
  await checkpointProviderCreateAttempt(attempt,{stage:'creating',operation:'broadcastId'})
  await checkpointProviderCreateAttempt(attempt,{stage:'unconfirmed',message:"YouTube didn't respond. Retry checks YouTube before creating it again."})
  await pool!.query("INSERT INTO public.provider_create_attempts(id,local_id,workspace_id,created_by,provider,generation,fingerprint,stage) VALUES($1,$2,$3,$4,'zoom',$5,'zoom-fingerprint','unconfirmed')",[randomUUID(),randomUUID(),fixture.workspaceId,fixture.userId,fixture.generation])
  expect(await fixtureMoc.streams.listProviderCreateAttempts(fixture.workspaceId)).toHaveLength(2)
  fixture.actorId=fixture.otherUserId
  expect(await fixtureMoc.streams.listProviderCreateAttempts(fixture.workspaceId)).toHaveLength(2)
  fixture.actorId=fixture.viewerId
  await expect(fixtureMoc.streams.listProviderCreateAttempts(fixture.workspaceId)).rejects.toMatchObject({status:403})
  fixture.actorId=fixture.userId
  expect(await fixtureMoc.streams.listProviderCreateAttempts(fixture.otherWorkspaceId)).toEqual([])
  fixture.actorId=fixture.otherUserId
  await dismissProviderCreation(attempt)
  expect(await fixtureMoc.streams.listProviderCreateAttempts(fixture.workspaceId)).toHaveLength(1)
  expect((await pool!.query('SELECT stage FROM public.provider_create_attempts WHERE id=$1',[attempt.id])).rows[0]).toEqual({stage:'reviewed'})
  expect(fixture.calls).toEqual([])
 })
 test('Viewer normal and legacy reads redact credentials while creator reads retain them; raw cdn is forbidden',async()=>{
  seedBroadcast();const [original]=await syncStreamsFromYouTube(fixture.workspaceId)
  fixture.actorId=fixture.viewerId
  expect((await list())[0]).toMatchObject({streamKey:null,ingestionUrl:null})
  expect(await fixtureMoc.streams.getStream(original.id,fixture.workspaceId)).toMatchObject({streamKey:null,ingestionUrl:null})
  const legacy=await fixtureMoc.integrations.youtubeRequest('/moc-records',{workspaceId:fixture.workspaceId});const body=await legacy.json() as {records:Array<{stream_key:null;updated_at:string}>}
  expect(body.records[0].stream_key).toBeNull();expect(body.records[0].updated_at).toMatch(/\.\d{6}Z$/)
  const raw=await fixtureMoc.integrations.youtubeRequest('/liveStreams?part=cdn&id=ingestion-a',{workspaceId:fixture.workspaceId});expect(raw.status).toBe(403)
  const publicIngestion=await fixtureMoc.integrations.youtubeRequest('/liveStreams?part=snippet&id=ingestion-a',{workspaceId:fixture.workspaceId});expect(JSON.stringify(await publicIngestion.json())).not.toContain('secret-ingestion-a')
  expect((await fixtureMoc.integrations.youtubeRequest('/liveBroadcasts?part=snippet&id=external',{workspaceId:fixture.workspaceId})).status).toBe(200)
  fixture.actorId=fixture.userId;expect((await list())[0].streamKey).toBe('secret-ingestion-a')
  const creatorLegacy=await fixtureMoc.integrations.youtubeRequest('/moc-records',{workspaceId:fixture.workspaceId});const record=(await creatorLegacy.json() as {records:Array<{id:string;updated_at:string}>}).records[0]
  await fixtureMoc.streams.updateStream(record.id,{title:'Fresh legacy version'},fixture.workspaceId,record.updated_at,fixture.generation)
 })
 test('an update-only member can edit a title without revealing or clearing encoder credentials',async()=>{
  seedBroadcast();await syncStreamsFromYouTube(fixture.workspaceId);fixture.actorId=fixture.editorId
  const [redacted]=await list();expect(redacted.streamKey).toBeNull();expect(redacted.ingestionUrl).toBeNull()
  await updateStream(redacted,{title:'Update-only title'})
  const current=(await list())[0]
  await runPlatform('upsertStreams',{records:[{youtube_broadcast_id:'external',youtube_stream_id:'ingestion-a',title:'Update-only sync',stream_key:null,ingestion_url:null,expected_updated_at:current.updatedAt}],generation:fixture.generation})
  const actual=(await pool!.query('SELECT title,stream_key,ingestion_url FROM public.streams WHERE id=$1',[redacted.id])).rows[0]
  expect(actual).toEqual({title:'Update-only sync',stream_key:'secret-ingestion-a',ingestion_url:'rtmp://ingestion-a'})
  const bound=(await list())[0]
  await runPlatform('upsertStreams',{records:[{youtube_broadcast_id:'external',youtube_stream_id:'ingestion-b',title:'Changed binding',stream_key:null,ingestion_url:null,expected_updated_at:bound.updatedAt}],generation:fixture.generation})
  expect((await pool!.query('SELECT youtube_stream_id,stream_key,ingestion_url FROM public.streams WHERE id=$1',[redacted.id])).rows[0]).toEqual({youtube_stream_id:'ingestion-b',stream_key:null,ingestion_url:null})
 })
 test('journal receipts enforce actor/workspace privacy, immutable identities, stage, revision and generation guards',async()=>{
  const attempt=createProviderCreateAttempt();await prepareProviderCreateAttempt(attempt,'youtube',fixture.workspaceId,fixture.generation,'fingerprint')
  const receiptInput=()=>({id:attempt.id,provider:'youtube' as const,generation:fixture.generation,revision:attempt.revision,stage:attempt.stage,operation:attempt.operation,remoteIds:attempt.remoteIds,message:attempt.message})
  await expect(runPlatform('checkpointProviderCreateAttempt',{...receiptInput(),stage:'complete'})).rejects.toThrow()
  await checkpointProviderCreateAttempt(attempt,{stage:'creating',operation:'broadcastId'})
  await checkpointProviderCreateAttempt(attempt,{stage:'remote',remoteIds:{broadcastId:'known-id'}})
  await expect(fixtureMoc.streams.checkpointProviderCreateAttempt({...receiptInput(),revision:attempt.revision-1,stage:'persisting'},fixture.workspaceId)).rejects.toMatchObject({status:409})
  await expect(fixtureMoc.streams.checkpointProviderCreateAttempt({...receiptInput(),remoteIds:{broadcastId:'replacement'},stage:'remote'},fixture.workspaceId)).rejects.toBeTruthy()
  await expect(fixtureMoc.streams.checkpointProviderCreateAttempt({...receiptInput(),stage:'persisting',generation:randomUUID()},fixture.workspaceId)).rejects.toMatchObject({status:409})
  for(const [actor,workspace] of [[fixture.userId,fixture.otherWorkspaceId],[fixture.viewerId,fixture.workspaceId]]){
   const result=await withActor({userId:actor,workspaceId:workspace,role:'moc_app'},db=>db.query('SELECT * FROM public.provider_create_attempts WHERE id=$1',[attempt.id]));expect(result.rows).toEqual([])
  }
  const teammate=await withActor({userId:fixture.otherUserId,workspaceId:fixture.workspaceId,role:'moc_app'},db=>db.query('SELECT id FROM public.provider_create_attempts WHERE id=$1',[attempt.id]));expect(teammate.rows).toHaveLength(1)
  await expect(withActor({userId:fixture.userId,workspaceId:fixture.workspaceId,role:'moc_app'},db=>db.query('UPDATE public.provider_create_attempts SET local_id=$2,revision=revision+1 WHERE id=$1',[attempt.id,randomUUID()]))).rejects.toMatchObject({code:'23514'})
  const receipt=(await pool!.query('SELECT * FROM public.provider_create_attempts WHERE id=$1',[attempt.id])).rows[0]
  expect(JSON.stringify(receipt)).not.toMatch(/fixture-access-secret|fixture-refresh-secret|streamName|ingestionAddress/)
 })
 test('a connection replaced during provider I/O cannot publish a stale response or local sync',async()=>{
  seedBroadcast();const nextGeneration=randomUUID();fixture.beforeBroadcastRead=async()=>{await pool!.query("UPDATE moc_private.integration_oauth_lifecycles SET generation=$2 WHERE provider='youtube' AND workspace_id=$1",[fixture.workspaceId,nextGeneration])}
  await expect(syncStreamsFromYouTube(fixture.workspaceId)).rejects.toMatchObject({status:409,code:'stale_connection'})
  expect(await list()).toEqual([]);fixture.generation=nextGeneration
 })
})
