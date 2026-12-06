// Broadcast and managed-picker recovery through the real Console. Loopback fixtures only.
async (page) => {
  const origin=new URL(page.url()).origin;
  if(!/^http:\/\/127\.0\.0\.1:\d+$/.test(origin))throw Error('Isolated loopback preview only');
  await page.unroute('**/api/**');page.removeAllListeners('pageerror');page.removeAllListeners('dialog');page.on('dialog',d=>d.accept());
  const pageErrors=[],missing=[],calls=[],results=[];page.on('pageerror',e=>pageErrors.push(e.message));
  const user={id:'rec-user',email:'recovery@example.test',name:'Recovery',surname:'Reviewer',emailVerified:true,image:null};
  const role={id:'admin',name:'Admin',can_create:true,can_read:true,can_update:true,can_delete:true,can_manage_roles:true};
  const workspaceId='rec-workspace';
  let profile={...user,avatarUrl:'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=',telegramChatId:'987654',currentDuty:'Camera',statusMessage:'Ready'};
  const stream={id:'rec-stream',workspaceId,youtubeBroadcastId:'yb1',youtubeStreamId:'ys1',title:'Recovery stream',description:'Existing stream description',thumbnailUrl:null,privacyStatus:'unlisted',isForKids:false,scheduledStartTime:'2030-12-18T10:00:00Z',actualStartTime:null,actualEndTime:null,streamStatus:'created',streamUrl:'https://example.test/watch',streamKey:'key',ingestionUrl:'rtmp://example.test',categoryId:'22',tags:[],latencyPreference:'normal',enableDvr:true,enableEmbed:true,enableAutoStart:false,enableAutoStop:false,playlistId:null,createdBy:user.id,createdAt:'2026-11-18T00:00:00Z',updatedAt:'2026-11-18T00:00:00.123456Z'};
  const meeting={id:'rec-meeting',workspaceId,zoomMeetingId:12345,topic:'Recovery meeting',description:'Existing meeting description',meetingType:'scheduled',startTime:'2030-12-18T10:00:00Z',duration:60,timezone:'Africa/Johannesburg',joinUrl:'https://example.test/join',password:'123',recurrenceType:'none',recurrenceInterval:null,recurrenceDays:null,waitingRoom:true,muteOnEntry:true,continuousChat:false,createdBy:user.id,createdAt:'2026-11-18T00:00:00Z',updatedAt:'2026-11-18T00:00:00.123456Z'};
  let broadcast={id:'rec-broadcast',workspaceId,createdBy:user.id,title:'Recovery broadcast',description:'Existing broadcast description',slug:'recovery-broadcast',kind:'audio',createdAt:'2026-11-18T00:00:00Z',updatedAt:'2026-11-18T00:00:00.123456Z',items:[{id:'rec-item',broadcastId:'rec-broadcast',title:'Audio one',sortOrder:1,storageBucket:'broadcast-media',storagePath:'fixture.mp3',publicUrl:'/api/storage/broadcast-media/fixture.mp3',mimeType:'audio/mpeg',fileSizeBytes:10000,durationSeconds:10,createdAt:'2026-11-18T00:00:00Z'}]};
  const venue={id:'rec-venue',name:'Main Hall',description:null,active:true};
  const venueBooking={id:'rec-venue-booking',workspaceId,venueId:venue.id,venueName:venue.name,venueDescription:null,eventId:null,eventName:null,eventOther:'Recovery event',trackingCode:'REC123',title:'Recovery venue booking',requestedBy:'Production team',status:'auto',startsAt:'2030-12-18T10:00:00Z',endsAt:'2030-12-18T12:00:00Z',recurrence:null,occurrences:[],cancelledAt:null,cancelledBy:null,cancelReason:null,approvedAt:null,approvedBy:null,rejectedAt:null,rejectedBy:null,createdAt:'2026-11-18T00:00:00Z',updatedAt:'2026-11-18T00:00:00Z'};
  const created = new Map(), uploadResults = new Map();
  let failStorage = false, failUpdate = false, failTypes = false, ambiguousCreate = false, unavailableRead = false;
  let dropCreate = false, loseAppendReply = false, appendReadUnavailable = false;
  let storageAttempts = 0, updateAttempts = 0, typeAttempts = 0, uploadId = 0;
  const createInputs = [];
  const updateInputs = [];
  const deleteInputs = [];
  let broadcastDeleted = false, failDeleteRefresh = false;
  function nextVersion() {
    return new Date(Math.max(Date.now(), Date.parse(broadcast.updatedAt) + 1000)).toISOString();
  }
  function projectPlaylist(input) {
    return input.playlist.map((reference, sortOrder) => {
      if (typeof reference === 'string') {
        const item = broadcast.items.find(item => item.id === reference);
        if (!item) throw Error('Unknown existing playlist item');
        return { ...item, sortOrder };
      }
      const object = uploadResults.get(reference.uploadId);
      if (!object) throw Error('Unknown upload reference');
      const caption = uploadResults.get(reference.captionUploadId);
      return {
        id: reference.uploadId, broadcastId: input.id, createdAt: '2026-11-19T00:00:00Z', sortOrder,
        title: object.fileName, storageBucket: object.bucket, storagePath: object.path, publicUrl: object.url,
        mimeType: object.contentType, fileSizeBytes: object.size, durationSeconds: reference.durationSeconds,
        ...(caption ? { captions: { storagePath: caption.path, publicUrl: caption.url } } : {}),
      };
    });
  }
  let assignedTypeId = null;
  let memberTypes = [{ id: 'type-member', name: 'Member', is_default: true }];
  const request = { id: 'rec-request', title: 'A synchronous request title', status: 'not_started', category: 'video', categoryName: 'Video', requestedBy: 'Media team', dueDate: null, who: '', what: '', when: '', where: '', why: '', how: '', flow: '', createdAt: '2026-11-18T00:00:00Z', updatedAt: '2026-11-18T00:00:00Z' };
  const wave = Buffer.alloc(16044);
  wave.write('RIFF', 0); wave.writeUInt32LE(wave.length - 8, 4); wave.write('WAVEfmt ', 8); wave.writeUInt32LE(16, 16); wave.writeUInt16LE(1, 20); wave.writeUInt16LE(1, 22); wave.writeUInt32LE(8000, 24); wave.writeUInt32LE(16000, 28); wave.writeUInt16LE(2, 32); wave.writeUInt16LE(16, 34); wave.write('data', 36); wave.writeUInt32LE(wave.length - 44, 40);
  const mediaFile = { name: 'recovery.wav', mimeType: 'audio/wav', buffer: wave };
  // A one-second VP8 WebM exercises the browser's real video decoder.
  const webm = Buffer.from('GkXfo59ChoEBQveBAULygQRC84EIQoKEd2VibUKHgQJChYECGFOAZwEAAAAAAAIAEU2bdLpNu4tTq4QVSalmU6yBoU27i1OrhBZUrmtTrIHWTbuMU6uEElTDZ1OsggEjTbuMU6uEHFO7a1OsggHq7AEAAAAAAABZAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAVSalmsCrXsYMPQkBNgIxMYXZmNjIuMy4xMDBXQYxMYXZmNjIuMy4xMDBEiYhAj0AAAAAAABZUrmvIrgEAAAAAAAA/14EBc8WIP1fgkIP+phycgQAitZyDdW5kiIEAhoVWX1ZQOIOBASPjg4QdzWUA4JCwgRC6gRCagQJVsIRVuYEBElTDZ/tzc59jwIBnyJlFo4dFTkNPREVSRIeMTGF2ZjYyLjMuMTAwc3PWY8CLY8WIP1fgkIP+phxnyKFFo4dFTkNPREVSRIeUTGF2YzYyLjExLjEwMCBsaWJ2cHhnyKFFo4hEVVJBVElPTkSHkzAwOjAwOjAxLjAwMDAwMDAwMAAfQ7Z1wueBAKOjgQAAgBACAJ0BKhAAEAAARwiFhYiZhIgCAgAMDWAA/v+rUICjmIEB9ACxAQAFEKwAGAAwP/QMAAAA/va5ABxTu2uRu4+zgQC3iveBAfGCAaPwgQM=', 'base64');
  // A trailing EBML Void element brings the file over the importer's 4 KiB size floor.
  const videoFile = { name: 'recovery.webm', mimeType: 'video/webm', buffer: Buffer.concat([webm, Buffer.from([0xec,0x4f,0xff]), Buffer.alloc(4095)]) };
  const captionsFile = { name: 'recovery.vtt', mimeType: 'text/vtt', buffer: Buffer.from('WEBVTT\n\n00:00:00.000 --> 00:00:01.000\nCaption\n') };
  const empty=new Set(['requests.list','requests.listArchived','requests.listAssignedIds', 'requests.listAssignees','requests.listCategories','checklists.list','bookings.list','equipment.list','venues.listEvents','overview.scheduledMessages','users.all','users.requestAssignees','users.invitations','users.memberTypes','telegram.listGroups','notification-settings.templates','notification-settings.telegramGroups']);
  function canonicalPath(raw){const url=new URL(raw);return url.pathname.endsWith('/_proxy')?url.pathname.slice(0,-7)+'/'+(url.searchParams.get('providerPath')||'').split('?')[0].replace(/^\//,''):url.pathname;}
  function routeKey(route){const path=canonicalPath(route.request().url());return path.startsWith('/api/platform/')?path.split('/').pop()+'.'+route.request().postDataJSON().operation:path+' '+route.request().method();}
  await page.route('**/api/**',async route=>{
    const path=canonicalPath(route.request().url());const key=routeKey(route);calls.push(key);let json;
    if(path==='/api/auth/get-session')json={session:{id:'rec-session',userId:user.id,expiresAt:'2099-01-01T00:00:00Z'},user};
    else if(path.startsWith('/api/youtube/v3/')){
      if(path.endsWith('/liveBroadcasts'))json={items:[{id:'yb1',etag:'etag-1',snippet:{title:stream.title,description:stream.description,scheduledStartTime:stream.scheduledStartTime},status:{privacyStatus:stream.privacyStatus,selfDeclaredMadeForKids:false},contentDetails:{boundStreamId:'ys1'}}]};
      else if(path.endsWith('/videoCategories'))json={items:[{id:'22',snippet:{title:'People & Blogs'}}]};
      else if(path.endsWith('/playlists'))json={items:[]};
      else if(path.endsWith('/moc-records'))json={records:[stream]};
      else{missing.push(key);return route.fulfill({status:500,json:{error:{message:'Missing '+key}}});}
    }else if(path.startsWith('/api/zoom/v2/')){if(path.endsWith('/moc-records'))json={records:[meeting]};else json={id:12345,topic:meeting.topic,agenda:meeting.description,type:2,start_time:meeting.startTime,duration:60,timezone:meeting.timezone,settings:{waiting_room:true,mute_upon_entry:true,continuous_meeting_chat:{enable:false}}};}
    else if(key==='users.getProfile')json=profile;
    else if(key==='users.getPreferences')json={defaultCalendarView:'week',overviewItemKinds:['request']};
    else if(key==='workspaces.directory')json={workspaces:[{id:workspaceId,name:'Recovery team',slug:'recovery-team',description:null}],memberships:[{workspaceId,userId:user.id,role}]};
    else if (path === '/api/storage/uploads' && route.request().method() === 'POST') {
      storageAttempts++;
      if (failStorage) return route.fulfill({status:503,json:{error:{code:'unavailable',message:'Retry this file upload.'}}});
      const { fileName, contentType, size } = route.request().postDataJSON();
      const id='upload-'+(++uploadId), storagePath='recovery/'+id+'/'+fileName;
      const result={bucket:'broadcast-media',path:storagePath,url:origin+'/api/storage/broadcast-media/'+storagePath,size,contentType};
      uploadResults.set(id,{ ...result, fileName }); json={...result,id,chunkSize:size,expectedChunks:1};
    }
    else if (/^\/api\/storage\/uploads\/[^/]+\/chunks\//.test(path) || path.endsWith('/finalize') || path.startsWith('/api/storage/objects/')) json={};
    else if (/^\/api\/storage\/uploads\/[^/]+$/.test(path)) json={id:path.split('/').pop(),status:'complete',result:uploadResults.get(path.split('/').pop()),errorCode:null};
    else if (path.startsWith('/api/storage/broadcast-media/')) return route.fulfill({contentType:'audio/wav',body:wave});
    else if(key==='requests.list')json=[request];
    else if(key==='requests.getById')json=request;
    else if(key==='requests.listCategories')json=[{id:'video',key:'video',name:'Video',description:null,active:true}];
    else if(key==='users.memberTypes')json=memberTypes;
    else if(key==='users.saveMemberType'){
      typeAttempts++;
      if(failTypes)return route.fulfill({status:503,json:{error:{code:'unavailable',message:'Retry this member type change.'}}});
      const input=route.request().postDataJSON().input;
      if(input.id)memberTypes=memberTypes.map(type=>type.id===input.id?{...type,name:input.name}:type);
      else memberTypes.push({id:'created-type-'+typeAttempts,name:input.name,is_default:false});
      json=null;
    }
    else if(key==='users.assignMemberType'){assignedTypeId=route.request().postDataJSON().input.typeId;json=null;}
    else if(key==='broadcasts.update'){
      updateAttempts++;
      if(failUpdate)return route.fulfill({status:503,json:{error:{code:'unavailable',message:'Retry this broadcast edit.'}}});
      const input=route.request().postDataJSON().input;
      updateInputs.push(input);
      if (input.expectedUpdatedAt !== broadcast.updatedAt) return route.fulfill({status:409,json:{error:{code:'conflict',message:'This broadcast changed after you opened it.'}}});
      broadcast={...broadcast,title:input.title,description:input.description,updatedAt:nextVersion(),items:projectPlaylist(input)};
      if (loseAppendReply) {
        loseAppendReply=false;
        appendReadUnavailable=true;
        return route.abort('failed');
      }
      json=broadcast;
    }
    else if(key==='broadcasts.create'){
      const input=route.request().postDataJSON().input;createInputs.push(input);
      if (dropCreate) { dropCreate=false; unavailableRead=true; return route.abort('failed'); }
      if(!created.has(input.id))created.set(input.id,{...input,createdBy:user.id,createdAt:'2026-11-19T00:00:00Z',updatedAt:'2026-11-19T00:00:00.000001Z',items:projectPlaylist(input)});
      if(ambiguousCreate){ambiguousCreate=false;unavailableRead=true;return route.fulfill({status:503,json:{error:{code:'unavailable',message:'The create reply was lost.'}}});}
      json=created.get(input.id);
    }
    else if(key==='users.availableRoles')json=[role];
    else if(key==='users.withRoles')json=[{...user,role,memberTypeId:assignedTypeId}];
    else if(key==='users.updateProfile'){profile={...profile,...route.request().postDataJSON().input};json=null;}
    else if(key==='push.config')json={enabled:false,publicKey:null};
    else if(key==='dailyQuotes.getDaily')json={quote:null,date:'2026-11-18',timezone:'Africa/Johannesburg',overridden:false};
    else if(key==='dailyQuotes.list')json=[];
    else if(key==='streams.list')json=[stream];
    else if(key==='streams.getStream'||key==='streams.get')json=stream;
    else if(key==='streams.listZoomMeetings')json=[meeting];
    else if(key==='streams.getZoomMeeting')json=meeting;
    else if(key==='streams.getYouTubeConnection')json={id:'yt',workspaceId,channelId:'channel1',channelTitle:'Recovery',connectedBy:user.id,createdAt:'2026-11-01T00:00:00Z',tokenExpiresAt:'2099-01-01T00:00:00Z',status:'active',presets:null};
    else if(key==='streams.getZoomConnection')json={id:'zoom',workspaceId,zoomUserId:'zu',email:user.email,displayName:'Recovery',connectedBy:user.id,createdAt:'2026-11-01T00:00:00Z',status:'active'};
    else if(key==='broadcasts.list')json=[...(broadcastDeleted ? [] : [broadcast]),...created.values()];
    else if(key==='broadcasts.getById'){
      const id=route.request().postDataJSON().input.id;
      if((unavailableRead&&id!==broadcast.id)||((failDeleteRefresh||appendReadUnavailable)&&id===broadcast.id))return route.fulfill({status:503,json:{error:{code:'unavailable',message:'Recovery read unavailable.'}}});
      json=id===broadcast.id?(broadcastDeleted?null:broadcast):created.get(id)||null;
    }
    else if(key==='broadcasts.delete'){
      const input=route.request().postDataJSON().input;
      deleteInputs.push(input);
      if(input.id!==broadcast.id||input.expectedUpdatedAt!==broadcast.updatedAt)return route.fulfill({status:409,json:{error:{code:'stale_delete',message:'The broadcast changed after you opened the confirmation.'}}});
      broadcastDeleted=true;
      json={cleanupQueued:true,kind:broadcast.kind,storagePaths:broadcast.items.map(item=>item.storagePath)};
    }
    else if(key==='venues.list')json=[venue];
    else if(key==='venueBookings.list')json=[venueBooking];
    else if(key==='venueBookings.getById')json=venueBooking;
    else if(key==='notification-settings.get')json={workspaceId,timezone:'Africa/Johannesburg',dateFormat:'day-month-year-time',autoArchiveCompletedRequestsDays:7,autoArchiveReturnedBookingsDays:7};
    else if (key === 'notification-settings.destinationReviews') json = { items: [], nextCursor: null };
    else if(key==='discussion.listComments'||key==='discussion.listActivity')json={items:[],nextCursor:null};
    else if(empty.has(key))json=[];
    else{missing.push(key);return route.fulfill({status:500,json:{error:{code:'fixture_missing',message:'Missing '+key}}});}
    return route.fulfill({json});
  });
  async function settle(){await page.evaluate(async()=>{await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));await Promise.all([...document.getAnimations()].map(a=>a.finished.catch(()=>{})));});}
  async function hit(button){await button.scrollIntoViewIfNeeded();return button.evaluate(el=>{const r=el.getBoundingClientRect(),top=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2);return {rect:{x:r.x,y:r.y,width:r.width,height:r.height},hit:top?.closest('button')?.getAttribute('aria-label')||top?.closest('button')?.textContent?.trim()||top?.textContent?.trim(),hitsButton:!!top&&(el===top||el.contains(top)),topTag:top?.tagName,topRole:top?.getAttribute('role')};});}
  const touch = await page.context().newCDPSession(page);
  async function activate(button, useTouch = false) {
    const geometry = await hit(button);
    if (!geometry.hitsButton) throw Error('Retry action blocked: '+JSON.stringify(geometry));
    if (!useTouch) { await button.click(); return; }
    const box=geometry.rect;
    await touch.send('Emulation.setTouchEmulationEnabled',{enabled:true,maxTouchPoints:1});
    await touch.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:box.x+box.width/2,y:box.y+box.height/2}]});
    await touch.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
    await touch.send('Emulation.setTouchEmulationEnabled',{enabled:false});
  }
  async function goto(path, theme) {
    await page.goto(origin+path);
    await page.locator('h1').first().waitFor();
    await page.evaluate(async value=>{await document.fonts.ready;document.documentElement.dataset.theme=value;},theme);
  }
  async function openBroadcast(theme) {
    await goto('/broadcasts',theme);
    await page.getByRole('button',{name:new RegExp('^'+broadcast.title)}).click();
    await page.getByRole('button',{name:'Edit Broadcast title',exact:true}).waitFor();
    await settle();
  }
  async function openUpload() {
    await page.getByRole('button',{name:'Upload',exact:true}).click();
    const dialog=page.getByRole('dialog',{name:'Upload files',exact:true});
    await dialog.waitFor();
    return dialog;
  }
  async function stageVideo(dialog, name) {
    const chooser=dialog.locator('input[type=file][multiple]');
    await chooser.setInputFiles({...videoFile,name});
    await dialog.getByText(name,{exact:true}).waitFor();
    await chooser.and(page.locator(':enabled')).waitFor({state:'attached'});
  }
  async function refreshBroadcastEditAccess(canUpdate) {
    role.can_update=canUpdate;
    const response=page.waitForResponse(result=>result.url().endsWith('/api/platform/workspaces') && result.request().postDataJSON().operation==='directory');
    await page.evaluate(()=>window.dispatchEvent(new Event('focus')));
    await response;
  }
  async function ensureFocus(control) {
    await control.and(page.locator(':focus')).waitFor({timeout:5000});
  }
  async function noErrorToast() {
    if(await page.getByRole('region',{name:'Notifications',exact:true}).getByText(/Couldn't create broadcast|Couldn't upload files|Couldn't create option|Couldn't update broadcast/).count()) throw Error('Error escaped into footer-covering toast.');
  }
  async function dismissOperationError(dialog, title) {
    const region=page.getByRole('region',{name:'Notifications',exact:true});
    const notice=region.getByText(title,{exact:true});
    await notice.waitFor();
    const card=region.getByRole('dialog').filter({hasText:title}).first();
    await card.waitFor();
    if(await region.getAttribute('aria-live')!=='polite' || await card.getAttribute('aria-hidden')==='true')throw Error(`${title} notification is not announced or accessible.`);
    await page.keyboard.press('F6');
    const dismiss=card.getByRole('button',{name:'Dismiss',exact:true});
    await dismiss.waitFor();
    await page.keyboard.press('Tab');
    await page.keyboard.press('Tab');
    if(!await dismiss.evaluate(element=>element===document.activeElement))throw Error(`${title} dismiss button is not reachable by keyboard.`);
    await page.keyboard.press('Enter');
    await notice.waitFor({state:'hidden'});
    const submit=dialog.getByRole('button',{name:/^(Create broadcast|Save)$/}).first();
    await submit.and(page.locator(':enabled')).waitFor();
    const geometry=await hit(submit);
    if(!geometry.hitsButton)throw Error(`The ${title} notification blocked the submit control: ${JSON.stringify(geometry)}`);
  }
  async function openCreateDraft(title, description) {
    await page.getByRole('button',{name:'New broadcast',exact:true}).click();
    const dialog = page.getByRole('dialog',{name:'New broadcast',exact:true});
    await dialog.getByRole('textbox',{name:'Broadcast title',exact:true}).fill(title);
    await dialog.getByRole('textbox',{name:'Broadcast description',exact:true}).fill(description);
    await dialog.locator('input[type=file]').setInputFiles(mediaFile);
    await dialog.getByText('recovery.wav',{exact:true}).first().waitFor();
    return dialog;
  }
  async function switchDraftToVideo(dialog) {
    const video = dialog.locator('label').filter({hasText:/^Video$/});
    await video.click();
    await video.locator('[role=radio][aria-checked=true]').waitFor();
    await dialog.getByText('recovery.wav',{exact:true}).first().waitFor({state:'hidden'});
    await dialog.locator('input[type=file][multiple]').setInputFiles(videoFile);
    await dialog.locator('input[aria-label="Caption file for recovery.webm"]').setInputFiles(captionsFile,{timeout:8000});
    await dialog.getByText('recovery.vtt',{exact:true}).waitFor();
  }
  let phase = 'opening recovery matrix';
  try {
    phase = 'Audio upload-start failure to captioned Video creation';
    await page.setViewportSize({width:390,height:844});
    await page.emulateMedia({colorScheme:'light',reducedMotion:'reduce'});
    await goto('/broadcasts','light');
    const title = 'Recovered video draft', description = 'Keep the description when changing media';
    let draft = await openCreateDraft(title, description);
    const createButton = draft.getByRole('button',{name:'Create broadcast',exact:true});
    const beforeCreate = createInputs.length, beforeStart = storageAttempts;
    failStorage = true;
    await activate(createButton);
    await draft.getByText('Retry this file upload.',{exact:true}).first().waitFor();
    await dismissOperationError(draft,"Couldn't create broadcast");
    await createButton.and(page.locator(':enabled')).waitFor();
    if (createInputs.length !== beforeCreate || storageAttempts !== beforeStart + 1) throw Error('The 503 did not stop creation before its record write.');
    failStorage = false;
    await switchDraftToVideo(draft);
    await activate(createButton,true);
    await draft.waitFor({state:'hidden',timeout:10000});
    const switched = createInputs[beforeCreate];
    const playlist = switched?.playlist[0];
    if (createInputs.length !== beforeCreate + 1 || !switched || switched.kind !== 'video' || switched.title !== title || switched.description !== description
      || switched.playlist.length !== 1 || uploadResults.get(playlist.uploadId)?.contentType !== 'video/webm'
      || uploadResults.get(playlist.captionUploadId)?.contentType !== 'text/vtt') throw Error('Video saved without its retained draft or captions.');
    await page.getByRole('heading',{name:title,exact:true}).waitFor();
    results.push({id:'broadcast-kind-change-before-write',result:'PASS'});

    for (const committed of [false, true]) {
      phase = committed ? 'Audio saved but reply lost' : 'Audio request lost before write';
      await goto('/broadcasts','light');
      const audioTitle = committed ? 'Previously committed audio' : 'Previously unsent audio';
      const audioDescription = 'Keep this original description';
      draft = await openCreateDraft(audioTitle, audioDescription);
      const beforeLostReply = createInputs.length, beforeAudioUpload = storageAttempts, beforeRecords = created.size;
      dropCreate = !committed;
      ambiguousCreate = committed;
      await activate(createButton);
      const retryOriginal = draft.getByRole('button',{name:'Retry previous save',exact:true});
      await retryOriginal.waitFor();
      await draft.getByRole('alert').getByText('Broadcast save unconfirmed',{exact:true}).waitFor();
      const lockedTitle = draft.getByRole('textbox',{name:'Broadcast title',exact:true});
      const lockedDescription = draft.getByRole('textbox',{name:'Broadcast description',exact:true});
      const video = draft.locator('label').filter({hasText:/^Video$/});
      if (!(await video.isDisabled())) throw Error('The Video choice stayed enabled during reconciliation.');
      await activate(video,true);
      await draft.locator('label').filter({hasText:/^Audio$/}).locator('[role=radio][aria-checked=true]').waitFor();
      if (!(await lockedTitle.isDisabled()) || !(await lockedDescription.isDisabled()) || !(await draft.locator('input[type=file][multiple]').isDisabled())
        || await lockedTitle.inputValue() !== audioTitle || await lockedDescription.inputValue() !== audioDescription
        || await createButton.count() || createInputs.length !== beforeLostReply + 1 || created.size !== beforeRecords + Number(committed)) {
        throw Error('An unconfirmed Audio draft allowed an edit or an uninformed replay.');
      }
      unavailableRead = false;
      await activate(retryOriginal,true);
      await draft.waitFor({state:'hidden',timeout:10000});
      const [initial, replay] = createInputs.slice(beforeLostReply);
      if (createInputs.length !== beforeLostReply + 2 || JSON.stringify(initial) !== JSON.stringify(replay)
        || storageAttempts !== beforeAudioUpload + 1 || created.size !== beforeRecords + 1
        || created.get(initial.id)?.kind !== 'audio') throw Error('Explicit recovery lost the original creation or upload identity.');
      await page.getByRole('heading',{name:audioTitle,exact:true}).waitFor();
      results.push({id:committed?'broadcast-retry-after-lost-reply':'broadcast-retry-after-unsent-write',result:'PASS'});
    }

    const audioBroadcast = broadcast;
    for (const { width, theme, replace, concurrent, losesEditAccess = false } of [
      { width: 1440, theme: 'dark', replace: true, concurrent: false },
      { width: 320, theme: 'light', replace: false, concurrent: false },
      { width: 390, theme: 'dark', replace: true, concurrent: true },
      { width: 390, theme: 'light', replace: false, concurrent: false, losesEditAccess: true },
    ]) {
      phase = `Q259 ${width}px ${losesEditAccess ? 'workspace edit access change' : concurrent ? 'concurrent playlist change' : replace ? 'intentional replacement' : 'unchanged retry'}`;
      const originalItems = ['First footage','Second footage'].map((title, index) => ({
        ...audioBroadcast.items[0], title, id: `footage-${index}`, sortOrder:index,
        storagePath:`footage-${index}.webm`, mimeType:'video/webm',
      }));
      broadcast = { ...audioBroadcast, kind:'video', items:originalItems };
      await page.setViewportSize({width,height:844});
      await page.emulateMedia({colorScheme:theme,reducedMotion:'reduce'});
      await openBroadcast(theme);
      let uploadDialog = await openUpload();
      const original = replace ? 'withdraw-this.webm' : 'retain-this.webm';
      const replacement = 'approved-instead.webm';
      await stageVideo(uploadDialog, original);
      const beforeWrites=updateInputs.length, beforeUploads=storageAttempts;
      const save=uploadDialog.getByRole('button',{name:'Save',exact:true});
      const retry=uploadDialog.getByRole('button',{name:'Retry previous save',exact:true});
      const pending=uploadDialog.getByRole('alert').getByText('Upload save unconfirmed',{exact:true});
      const removeOriginal=uploadDialog.getByRole('button',{name:'Remove '+original,exact:true});
      const caption=uploadDialog.getByRole('button',{name:'Add WebVTT captions for '+original,exact:true});
      loseAppendReply=true;
      await save.press('Enter');
      await pending.waitFor();
      await ensureFocus(retry);
      if (!await removeOriginal.isDisabled() || !await caption.isDisabled() || !await uploadDialog.locator('input[type=file][multiple]').isDisabled()
        || updateInputs.length !== beforeWrites+1 || storageAttempts !== beforeUploads+1) throw Error('The first submitted draft was editable during recovery.');
      await removeOriginal.click({force:true});
      await uploadDialog.getByText(original,{exact:true}).waitFor();
      if (!losesEditAccess) await page.screenshot({path:`output/playwright/hrec/q259-pending-${width}.png`});

      if (width===1440) {
        await retry.press('Enter');
        await page.waitForFunction(() => document.querySelector('[role="dialog"] [aria-busy="true"]') === null);
        await pending.waitFor();
        if (!await removeOriginal.isDisabled() || updateInputs.length!==beforeWrites+2 || storageAttempts!==beforeUploads+1) throw Error('A stale retry with failed verification unlocked the previous append.');
      }
      if (losesEditAccess) {
        await refreshBroadcastEditAccess(false);
        await uploadDialog.getByRole('alert').getByText(/You need edit access to retry the previous save/).waitFor();
        if (!await retry.isDisabled() || !await removeOriginal.isDisabled() || !await uploadDialog.locator('input[type=file][multiple]').isDisabled()) {
          throw Error('Losing edit access unlocked the previous append or offered a new save.');
        }
        await retry.click({force:true});
        if (updateInputs.length!==beforeWrites+1 || storageAttempts!==beforeUploads+1) throw Error('A write occurred without edit access.');
        await page.screenshot({path:'output/playwright/hrec/q259-access-390.png'});
        await refreshBroadcastEditAccess(true);
        await retry.and(page.locator(':enabled')).waitFor();
      }
      if (concurrent) broadcast = { ...broadcast, description:'Concurrent change', updatedAt:nextVersion() };
      const settledVersion = broadcast.updatedAt;
      appendReadUnavailable=false;
      await activate(retry,width<768);
      if (concurrent) {
        const review=uploadDialog.getByRole('button',{name:'Review playlist',exact:true});
        await uploadDialog.getByRole('alert').getByText('Review the saved playlist',{exact:true}).waitFor();
        if (!await removeOriginal.isDisabled() || await save.count()) throw Error('The concurrently changed playlist could be overwritten from the draft.');
        await page.screenshot({path:`output/playwright/hrec/q259-review-${width}.png`});
        await activate(review,true);
      }
      await uploadDialog.waitFor({state:'hidden'});
      await page.getByText(original,{exact:true}).waitFor();
      if (concurrent) await page.getByText('Concurrent change',{exact:true}).waitFor();
      const retries=updateInputs.slice(beforeWrites);
      const originalRef=retries[0].playlist.at(-1);
      if (retries.length!==(width===1440?3:2) || retries.some(input=>JSON.stringify(input)!==JSON.stringify(retries[0]))
        || !originalRef.uploadId || storageAttempts!==beforeUploads+1 || broadcast.items.filter(item=>item.title===original).length!==1) {
        throw Error('Confirming the original append changed its compact payload, upload count, or item count.');
      }

      if (replace) {
        await page.getByRole('button',{name:'Remove '+original,exact:true}).press('Enter');
        await page.getByText(original,{exact:true}).waitFor({state:'hidden'});
        await page.getByRole('button',{name:'Upload',exact:true}).and(page.locator(':enabled')).waitFor();
        const afterRemoval = broadcast.updatedAt;
        if (updateInputs.at(-1).expectedUpdatedAt!==settledVersion || JSON.stringify(updateInputs.at(-1).playlist)!==JSON.stringify(originalItems.map(item=>item.id))) {
          throw Error('Intentional removal did not use the latest version and exact existing playlist.');
        }
        uploadDialog=await openUpload();
        await stageVideo(uploadDialog,replacement);
        await activate(uploadDialog.getByRole('button',{name:'Save',exact:true}),width<768);
        await uploadDialog.waitFor({state:'hidden'});
        await page.getByText(replacement,{exact:true}).waitFor();
        const finalWrite=updateInputs.at(-1);
        if (finalWrite.expectedUpdatedAt!==afterRemoval || finalWrite.playlist.at(-1).uploadId===originalRef.uploadId || storageAttempts!==beforeUploads+2
          || JSON.stringify(broadcast.items.map(item=>item.title))!==JSON.stringify([...originalItems.map(item=>item.title),replacement])) {
          throw Error('The replacement retained the withdrawn track or changed the existing order.');
        }
        await page.screenshot({path:`output/playwright/hrec/q259-replaced-${width}.png`});
      }
      results.push({id:'Q259',width,replace,concurrent,losesEditAccess,result:'PASS'});
    }
    broadcast = audioBroadcast;

    for (const field of ['title','description']) {
      phase = 'Concurrent Broadcast '+field+' edit';
      await openBroadcast('light');
      const name = 'Broadcast '+field;
      const trigger = page.getByRole('button',{name:'Edit '+name,exact:true});
      const input = page.getByRole('textbox',{name,exact:true});
      const mine = 'Local '+field+' edit', latest = 'Remote '+field+' edit';
      await trigger.click();
      await input.fill(mine);
      broadcast = { ...broadcast, [field]:latest, updatedAt:nextVersion() };
      const beforeConflict = updateAttempts;
      await input.press('Enter');
      const conflict = page.getByRole('region',{name:'Resolve conflicting edits'});
      await conflict.getByText(mine,{exact:true}).waitFor({timeout:8000});
      await conflict.getByText(latest,{exact:true}).waitFor();
      await page.screenshot({path:`output/playwright/hrec/broadcast-${field}-conflict-light-390.png`});
      await input.press('Enter');
      if (updateAttempts !== beforeConflict + 1 || await page.getByRole('button',{name:'Retry',exact:true}).count()) throw Error('An unresolved inline conflict could write over the latest value.');
      const choice = field === 'title' ? 'Keep mine' : 'Use latest';
      await activate(conflict.getByRole('button',{name:choice+' for '+name,exact:true}),true);
      await input.waitFor({state:'hidden'});
      await ensureFocus(trigger);
      const kept = field === 'title';
      if (broadcast[field] !== (kept ? mine : latest) || updateAttempts !== beforeConflict + (kept ? 2 : 1)) throw Error('The inline edit choice did not preserve the selected value.');
      results.push({id:'broadcast-conflicting-'+field,result:'PASS'});
    }

    for (const theme of ['light','dark']) for (const width of [1440,390,320]) {
      phase = `${theme} ${width} layout`;
      await page.setViewportSize({width,height:844});
      await page.emulateMedia({colorScheme:theme,reducedMotion:'reduce'});
      broadcast={...broadcast,title:'Recovery broadcast',description:'Existing broadcast description'};
      for (const field of ['title','description']) {
        phase = `${theme} ${width} ${field} keyboard cancel`;
        await openBroadcast(theme);
        const name='Broadcast '+field, trigger=page.getByRole('button',{name:'Edit '+name,exact:true});
        await trigger.focus();await trigger.press('Enter');
        const input=page.getByRole('textbox',{name,exact:true});
        await ensureFocus(input);
        const beforeCancel=updateAttempts;
        await input.fill('Cancelled '+field);await page.keyboard.press('Escape');await ensureFocus(trigger);
        if(updateAttempts!==beforeCancel)throw Error('Escape saved the cancelled draft.');
        phase = `${theme} ${width} ${field} failure and retry`;
        await trigger.press('Enter');await ensureFocus(input);await input.fill('A retained '+field+' draft');
        failUpdate=true;
        await input.press('Enter');
        await input.locator('..').getByRole('alert').waitFor();
        if(await input.inputValue()!=='A retained '+field+' draft')throw Error('Failed inline save lost draft.');
        await noErrorToast();
        const before=updateAttempts;
        await activate(input.locator('..').getByRole('button',{name:'Retry',exact:true}));
        await input.locator('..').getByRole('alert').waitFor();
        if(updateAttempts!==before+1)throw Error('Normal inline retry did not send one save.');
        await page.screenshot({path:`output/playwright/hrec/accepted-inline-${field}-${theme}-${width}.png`});
        failUpdate=false;
        await activate(input.locator('..').getByRole('button',{name:'Retry',exact:true}),width<768);
        await input.waitFor({state:'hidden'});await ensureFocus(trigger);
      }
      broadcast={...broadcast,title:'Recovery broadcast',description:'Existing broadcast description'};
      for(const form of ['create','upload']) {
        phase = `${theme} ${width} ${form}`;
        await openBroadcast(theme);
        if(form==='create') {
          await page.getByRole('button',{name:'Close broadcast',exact:true}).click();
          await page.getByRole('button',{name:'New broadcast',exact:true}).click();
        } else await page.getByRole('button',{name:'Upload',exact:true}).click();
        const dialog=page.getByRole('dialog',{name:form==='create'?'New broadcast':'Upload files',exact:true});
        await dialog.waitFor();
        if(form==='create') {
          await dialog.getByRole('textbox',{name:'Broadcast title',exact:true}).fill('Retained creation draft');
          const mediaType=dialog.getByRole('radiogroup',{name:/^Media type/});
          const audio=mediaType.getByRole('radio',{name:'Audio',exact:true});
          const video=mediaType.getByRole('radio',{name:'Video',exact:true});
          await audio.focus();
          await audio.press('ArrowRight');
          if (!await video.evaluate(element => element === document.activeElement)) throw Error('Media type did not move keyboard focus to Video.');
          await video.press('Space');
          await mediaType.getByRole('radio',{name:'Video',exact:true,checked:true}).waitFor();
          await video.press('ArrowLeft');
          await audio.press('Space');
          await mediaType.getByRole('radio',{name:'Audio',exact:true,checked:true}).waitFor();
        }
        await dialog.locator('input[type=file]').setInputFiles(mediaFile);
        await dialog.getByText('recovery.wav',{exact:true}).first().waitFor();
        const save=dialog.getByRole('button',{name:form==='create'?'Create broadcast':'Save',exact:true});
        if(form==='create' && width===390 && theme==='light') {
          const description=dialog.getByRole('textbox',{name:'Broadcast description',exact:true});
          const before=storageAttempts;
          await description.fill('楽'.repeat(22_000));
          await activate(save);
          await dialog.getByText('This playlist is too large to save. Remove some tracks or shorten the description and try again.',{exact:true}).waitFor();
          if(storageAttempts!==before)throw Error('An oversized Broadcast command started a storage upload.');
          await description.clear();
        }
        failStorage=true;
        for(const useTouch of [false,false,true]){
          const before=storageAttempts;
          await activate(save,useTouch&&width<768);
          await dismissOperationError(dialog,form==='create'?"Couldn't create broadcast":"Couldn't upload files");
          await save.and(page.locator(':enabled')).waitFor();
          if(storageAttempts!==before+1)throw Error('Normal footer retry did not send upload.');
        }
        await page.screenshot({path:`output/playwright/hrec/accepted-broadcast-${form}-${theme}-${width}.png`});
        failStorage=false;
        if(form==='create'){
          const firstInputs=createInputs.length, firstUploads=uploadId;
          ambiguousCreate=true;
          await activate(save);
          await dialog.getByRole('alert').filter({hasText:'Broadcast save unconfirmed'}).waitFor();
          unavailableRead=false;
          await activate(dialog.getByRole('button',{name:'Retry previous save',exact:true}),width<768);
          await dialog.waitFor({state:'hidden'});
          const inputs=createInputs.slice(firstInputs);
          if(inputs.length!==2||inputs[0].id!==inputs[1].id||inputs[0].slug!==inputs[1].slug||uploadId!==firstUploads+1)throw Error('Ambiguous retry changed creation/upload identity.');
        }else{
          await activate(save,width<768);
          await dialog.waitFor({state:'hidden'});
        }
      }
      memberTypes=[{id:'type-member',name:'Member',is_default:true}];
      phase = `${theme} ${width} member type`;
      await goto('/members',theme);
      await page.getByRole('combobox',{name:'Member type for Recovery',exact:true}).click();
      const search=width<768?page.getByPlaceholder('Search member type for recovery',{exact:true}):page.getByRole('combobox',{name:'Member type for Recovery',exact:true});
      await search.fill('Volunteer retained');
      failTypes=true;
      await page.getByRole('button',{name:'Create “Volunteer retained”',exact:true}).click();
      await page.getByRole('alert').filter({hasText:"Couldn't create option"}).waitFor();
      const retry=page.getByRole('button',{name:'Retry',exact:true});
      const before=typeAttempts;
      await activate(retry,width<768);
      await page.getByRole('alert').filter({hasText:"Couldn't create option"}).waitFor();
      if(typeAttempts!==before+1||await search.inputValue()!=='Volunteer retained')throw Error('Managed picker retry lost query or did not execute.');
      await noErrorToast();
      await page.screenshot({path:`output/playwright/hrec/accepted-member-type-${theme}-${width}.png`});
      failTypes=false;await activate(retry);
      await page.getByRole('alert').filter({hasText:"Couldn't create option"}).waitFor({state:'hidden'});
      await page.waitForFunction(()=>document.querySelector('[aria-label="Member type for Recovery"]')?.getAttribute('aria-expanded')==='false');
      await page.getByRole('combobox',{name:'Member type for Recovery',exact:true}).click();
      await page.getByRole('button',{name:'Manage Volunteer retained',exact:true}).click();
      await page.getByRole('menuitem',{name:'Rename',exact:true}).click();
      const renameInput=page.getByRole('textbox',{name:'Rename Volunteer retained',exact:true});
      await renameInput.fill('Volunteer renamed');
      const saveRename=page.getByRole('button',{name:'Save rename',exact:true});
      failTypes=true;
      for(const useTouch of [false,true]){
        const beforeRename=typeAttempts;
        await activate(saveRename,useTouch&&width<768);
        await page.getByRole('alert').filter({hasText:"Couldn't rename option"}).waitFor();
        if(typeAttempts!==beforeRename+1||await renameInput.inputValue()!=='Volunteer renamed')throw Error('Rename retry lost draft or did not save.');
        await noErrorToast();
      }
      await page.screenshot({path:`output/playwright/hrec/accepted-member-type-rename-${theme}-${width}.png`});
      failTypes=false;await activate(saveRename);await renameInput.waitFor({state:'hidden'});
      phase = `${theme} ${width} Request focus`;
      await goto('/requests/rec-request',theme);
      const requestTrigger=page.getByRole('button',{name:'Edit Request title',exact:true});
      await requestTrigger.click();const requestEditor=page.getByRole('textbox',{name:'Request title',exact:true});
      await requestEditor.fill('Synchronous local edit');await requestEditor.press('Enter');await ensureFocus(requestTrigger);
      await requestTrigger.press('Enter');await requestEditor.fill('Tab commits locally');await requestEditor.press('Tab');
      await ensureFocus(page.getByRole('combobox',{name:'Request status',exact:true}));
      await requestTrigger.click();await requestEditor.fill('Pointer commits locally');
      const requester=page.getByRole('textbox',{name:'Requested by',exact:true});await requester.click();await ensureFocus(requester);
      results.push({theme,width,result:'PASS'});
    }
    phase = 'Broadcast stale delete on mobile';
    const width=390;
    await page.setViewportSize({width,height:844});
    await openBroadcast('dark');
    const deleteButton=page.getByRole('button',{name:'Delete broadcast',exact:true});
    await activate(deleteButton,true);
    const confirmation=page.getByRole('alertdialog',{name:'Delete broadcast?',exact:true});
    await confirmation.waitFor();
    const previousVersion=broadcast.updatedAt;
    broadcast={...broadcast,title:'Updated by another broadcast editor',updatedAt:'2099-01-01T00:00:00.123456Z'};
    await activate(confirmation.getByRole('button',{name:'Delete broadcast',exact:true}),true);
    await confirmation.getByRole('alert').filter({hasText:'The broadcast changed'}).waitFor();
    if(broadcastDeleted||deleteInputs.length!==1||deleteInputs[0].expectedUpdatedAt!==previousVersion)throw Error('The stale confirmation lost its original version.');
    const refresh=confirmation.getByRole('button',{name:'Refresh details',exact:true});
    await page.screenshot({path:'output/playwright/hrec/stale-broadcast-delete-dark-390.png'});
    failDeleteRefresh=true;
    await activate(refresh,true);
    await confirmation.getByRole('alert').filter({hasText:'Recovery read unavailable'}).waitFor();
    failDeleteRefresh=false;
    await activate(refresh,true);
    await confirmation.waitFor({state:'hidden'});
    await page.getByRole('heading',{name:broadcast.title,exact:true}).waitFor();
    if(broadcastDeleted||deleteInputs.length!==1)throw Error('Refresh deleted the broadcast without reconfirmation.');
    await activate(deleteButton,true);
    await activate(confirmation.getByRole('button',{name:'Delete broadcast',exact:true}),true);
    await confirmation.waitFor({state:'hidden'});
    await page.getByText('Broadcast deleted',{exact:true}).waitFor();
    if(!broadcastDeleted||deleteInputs.length!==2||deleteInputs[1].expectedUpdatedAt!==broadcast.updatedAt)throw Error('Reconfirmation did not use the updated Broadcast version.');
    results.push({id:'Q193-stale-broadcast-delete',width,result:'PASS'});
  } catch (error) {
    const focus = await page.evaluate(() => ({ tag: document.activeElement?.tagName, label: document.activeElement?.getAttribute('aria-label'), text: document.activeElement?.textContent?.slice(0, 100) }));
    await page.screenshot({path:'output/playwright/hrec/broadcast-recovery-failure.png'});
    throw Error(`${phase}: ${error.message}. Focus ${JSON.stringify(focus)}.`);
  } finally { await touch.detach(); }
  if(missing.length||pageErrors.length)throw Error(JSON.stringify({missing,pageErrors}));
  return {results,missing,pageErrors};
}
