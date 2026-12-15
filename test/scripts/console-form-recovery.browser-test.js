// Maintained regression for scoped inline retry and pending form locks. API traffic is intercepted.
async (page) => {
  const origin=new URL(page.url()).origin;
  if(!/^http:\/\/127\.0\.0\.1:\d+$/.test(origin))throw Error('Use an isolated static preview.');
  await page.unroute('**/api/**');page.removeAllListeners('pageerror');page.removeAllListeners('dialog');page.on('dialog',d=>d.accept());
  const pageErrors=[],missing=[],calls=[],results=[];page.on('pageerror',e=>pageErrors.push(e.message));
  const user={id:'rec-user',email:'recovery@example.test',name:'Recovery',surname:'Reviewer',emailVerified:true,image:null};
  const role={id:'admin',name:'Admin',can_create:true,can_read:true,can_update:true,can_delete:true,can_manage_roles:true};
  const viewerRole={id:'viewer',name:'Viewer',can_create:false,can_read:true,can_update:false,can_delete:false,can_manage_roles:false};
  const workspaceId='rec-workspace';
  const workspace={id:workspaceId,name:'Recovery team',slug:'recovery-team',description:null};
  const membership={workspaceId,userId:user.id,role};
  const invitations=[{id:'rec-invite',email:'pending@example.test',createdAt:'2026-11-18T00:00:00Z',expiresAt:'2030-01-01T00:00:00Z',role:{id:'viewer',name:'Viewer'}}];
  let partialInviteNext=false;
  let pendingAttempts = [];
  const acknowledged = [];
  let profile={...user,avatarUrl:'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=',telegramChatId:'987654',currentDuty:'Camera',statusMessage:'Ready'};
  const stream={id:'rec-stream',workspaceId,youtubeBroadcastId:'yb1',youtubeStreamId:'ys1',title:'Recovery stream',description:'Existing stream description',thumbnailUrl:null,privacyStatus:'unlisted',isForKids:false,scheduledStartTime:'2030-12-18T10:00:00Z',actualStartTime:null,actualEndTime:null,streamStatus:'created',streamUrl:'https://example.test/watch',streamKey:'key',ingestionUrl:'rtmp://example.test',categoryId:'22',tags:[],latencyPreference:'normal',enableDvr:true,enableEmbed:true,enableAutoStart:false,enableAutoStop:false,playlistId:null,createdBy:user.id,createdAt:'2026-11-18T00:00:00Z',updatedAt:'2026-11-18T00:00:00.123456Z'};
  const meeting={id:'rec-meeting',workspaceId,zoomMeetingId:12345,topic:'Recovery meeting',description:'Existing meeting description',meetingType:'scheduled',startTime:'2030-12-18T10:00:00Z',duration:60,timezone:'Africa/Johannesburg',joinUrl:'https://example.test/join',password:'123',recurrenceType:'none',recurrenceInterval:null,recurrenceDays:null,waitingRoom:true,muteOnEntry:true,continuousChat:false,createdBy:user.id,createdAt:'2026-11-18T00:00:00Z',updatedAt:'2026-11-18T00:00:00.123456Z'};
  const venue={id:'rec-venue',name:'Main Hall',description:null,active:true};
  const venueBooking={id:'rec-venue-booking',workspaceId,venueId:venue.id,venueName:venue.name,venueDescription:null,eventId:null,eventName:null,eventOther:'Recovery event',trackingCode:'REC123',title:'Recovery venue booking',requestedBy:'Production team',status:'auto',startsAt:'2030-12-18T10:00:00Z',endsAt:'2030-12-18T12:00:00Z',recurrence:null,occurrences:[],cancelledAt:null,cancelledBy:null,cancelReason:null,approvedAt:null,approvedBy:null,rejectedAt:null,rejectedBy:null,createdAt:'2026-11-18T00:00:00Z',updatedAt:'2026-11-18T00:00:00Z'};
  const empty=new Set(['requests.list','requests.listArchived','requests.listAssignedIds', 'requests.listAssignees','requests.listCategories','checklists.list','bookings.list','equipment.list','venues.listEvents','overview.scheduledMessages','users.all','users.requestAssignees','users.invitations','users.memberTypes','telegram.listGroups','notification-settings.templates','notification-settings.telegramGroups']);
  function canonicalPath(raw){const url=new URL(raw);return url.pathname.endsWith('/_proxy')?url.pathname.slice(0,-7)+'/'+(url.searchParams.get('providerPath')||'').split('?')[0].replace(/^\//,''):url.pathname;}
  function routeKey(route){const path=canonicalPath(route.request().url());return path.startsWith('/api/platform/')?path.split('/').pop()+'.'+route.request().postDataJSON().operation:path+' '+route.request().method();}
  await page.route('**/api/**',async route=>{
    const path=canonicalPath(route.request().url());const key=routeKey(route);calls.push(key);let json;
    if(path==='/api/auth/get-session')json={session:{id:'rec-session',userId:user.id,expiresAt:'2099-01-01T00:00:00Z'},user};
    else if(path.startsWith('/api/youtube/v3/')){
      if(path.endsWith('/channels'))json={items:[{id:'channel1'}]};
      else if(path.endsWith('/liveBroadcasts'))json={items:[{id:'yb1',etag:'etag-1',snippet:{title:stream.title,description:stream.description,scheduledStartTime:stream.scheduledStartTime},status:{privacyStatus:stream.privacyStatus,selfDeclaredMadeForKids:false,lifeCycleStatus:'ready'},contentDetails:{boundStreamId:'ys1'}}]};
      else if(path.endsWith('/videos'))json={items:[{id:'yb1',snippet:{title:stream.title,description:stream.description,categoryId:'22',tags:[]},status:{privacyStatus:'unlisted',selfDeclaredMadeForKids:false}}]};
      else if(path.endsWith('/videoCategories'))json={items:[{id:'22',snippet:{title:'People & Blogs'}}]};
      else if(path.endsWith('/playlists'))json={items:[]};
      else if(path.endsWith('/moc-records'))json={records:[stream]};
      else{missing.push(key);return route.fulfill({status:500,json:{error:{message:'Missing '+key}}});}
    }else if(path.startsWith('/api/zoom/v2/')){if(path.endsWith('/moc-records'))json={records:[meeting]};else json={id:12345,topic:meeting.topic,agenda:meeting.description,type:2,start_time:meeting.startTime,duration:60,timezone:meeting.timezone,settings:{waiting_room:true,mute_upon_entry:true,continuous_meeting_chat:{enable:false}}};}
    else if(key==='users.getProfile')json=profile;
    else if(key==='users.getPreferences')json={defaultCalendarView:'week',overviewItemKinds:['request']};
    else if(key==='workspaces.directory')json={workspaces:[workspace],memberships:[membership]};
    else if(key==='users.availableRoles')json=[role,viewerRole];
    else if(key==='users.invitations')json=invitations;
    else if(key==='users.invite'){
      const input=route.request().postDataJSON().input;
      const invitation={id:'rec-invite-new',email:input.email,createdAt:'2026-11-18T00:00:00Z',expiresAt:'2030-01-01T00:00:00Z',role:viewerRole};
      invitations.push(invitation);
      json={invitation,emailSent:!partialInviteNext};
      partialInviteNext=false;
    }
    else if(key==='users.withRoles')json=[{...user,role,memberTypeId:null}];
    else if(key==='users.updateProfile'){profile={...profile,...route.request().postDataJSON().input};json=null;}
    else if(path.startsWith('/api/notifications/'))json={delivered:0,skipped:0,failed:0};
    else if(key==='push.config')json={enabled:false,publicKey:null};
    else if(key==='dailyQuotes.getDaily')json={quote:null,date:'2026-11-18',timezone:'Africa/Johannesburg',overridden:false};
    else if(key==='dailyQuotes.list')json=[];
    else if(key==='streams.list')json=[stream];
    else if(key==='streams.listYouTubePlaylists')json=[];
    else if(key==='streams.upsertStreams'||key==='streams.upsertZoomMeetings')json=null;
      else if(key==='streams.getStream'||key==='streams.get')json=stream;
      else if(key==='streams.hydrateYouTubeBroadcasts')json=(route.request().postDataJSON().input.ids ?? []).filter(id=>id==='yb1').map(()=>({youtube_broadcast_id:'yb1',youtube_stream_id:'ys1',stream_key:'key',ingestion_url:'rtmp://example.test',category_id:'22',tags:[],playlist_id:null}));
    else if(key==='streams.listZoomMeetings')json=[meeting];
    else if(key==='streams.getZoomMeeting')json=meeting;
    else if(key==='streams.acknowledgeProviderCreateAttempt'){const id=route.request().postDataJSON().input.id;acknowledged.push(id);pendingAttempts=pendingAttempts.filter(attempt=>attempt.id!==id);json=null;}
    else if(key==='streams.listProviderCreateAttempts')json=pendingAttempts;
    else if(key==='streams.getYouTubeConnection')json={id:'yt',workspaceId,channelId:'channel1',channelTitle:'Recovery',connectedBy:user.id,createdAt:'2026-11-01T00:00:00Z',tokenExpiresAt:'2099-01-01T00:00:00Z',status:'active',generation:'fixture-generation',presets:null};
    else if(key==='streams.getZoomConnection')json={id:'zoom',workspaceId,zoomUserId:'zu',email:user.email,displayName:'Recovery',connectedBy:user.id,createdAt:'2026-11-01T00:00:00Z',status:'active',generation:'fixture-generation'};
    else if(key==='venues.list')json=[venue];
    else if(key==='venueBookings.list')json=[venueBooking];
    else if(key==='venueBookings.getById')json=venueBooking;
    else if(key==='notification-settings.get')json={workspaceId,timezone:'Africa/Johannesburg',dateFormat:'day-month-year-time',autoArchiveCompletedRequestsDays:7,autoArchiveReturnedBookingsDays:7};
    else if(key==='discussion.listComments'||key==='discussion.listActivity')json={items:[],nextCursor:null};
    else if(empty.has(key))json=[];
    else{missing.push(key);return route.fulfill({status:500,json:{error:{code:'fixture_missing',message:'Missing '+key}}});}
    return route.fulfill({json});
  });
  const touch = await page.context().newCDPSession(page);
  await touch.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 1 });
  async function openProfile() {
    await page.getByRole('button', { name: /Account menu for/ }).click();
    if (await page.evaluate(() => innerWidth < 768)) {
      await page.getByRole('dialog', { name: 'Workspace and account', exact: true }).getByRole('button', { name: 'Edit profile', exact: true }).click();
    } else {
      await page.getByRole('menuitem', { name: 'Edit profile', exact: true }).click();
    }
  }
  const errorTitles = { 'venue-create': "Couldn't add venue", 'venue-rename': "Couldn't update venue", 'venue-cancel': "Couldn't cancel booking", 'venue-reject': "Couldn't complete action", 'profile-text': "Couldn't update profile", 'profile-photo': "Couldn't upload photo", 'stream-edit': "Couldn't update stream", 'meeting-edit': "Couldn't update meeting", 'template-save': "Couldn't save template", 'invitation-create': "Couldn't send invitation", 'invitation-resend': "Couldn't update invitation", 'invitation-revoke': "Couldn't update invitation" };
  async function settle() { await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))); }
  async function confirmAndSettle(confirm) { await confirm.click(); await confirm.waitFor({ state: 'hidden' }); }
  async function dismissNotification(title) {
    const region=page.getByRole('region',{name:'Notifications',exact:true});
    const card=region.getByRole('dialog').filter({hasText:title}).first();
    await card.waitFor();
    if(await region.getAttribute('aria-live')!=='polite' || await card.getAttribute('aria-hidden')==='true')throw Error(title+' notification is not announced or accessible');
    await page.keyboard.press('F6');
    const dismiss=card.getByRole('button',{name:'Dismiss',exact:true});
    await dismiss.waitFor();
    await page.keyboard.press('Tab');
    await page.keyboard.press('Tab');
    if(!await dismiss.evaluate(element=>element===document.activeElement))throw Error(title+' notification dismiss button is not reachable by keyboard');
    await page.keyboard.press('Enter');
    await card.waitFor({state:'detached'});
  }
  async function probe(name, key, button, field, confirm, floatingFeedback=false) {
    let release, captured;
    let attempts = 0;
    const started = new Promise(resolve => { captured = resolve; });
    const handler = async route => {
      if (routeKey(route) !== key) return route.fallback();
      attempts += 1;
      captured();
      if (attempts === 1) await new Promise(resolve => { release = resolve; });
      return route.fulfill({ status: 503, json: { error: { code: 'unavailable', message: 'Please retry this retained form.' } } });
    };
    await page.route('**/api/**', handler);
    try {
      const retained = field ? await field.inputValue() : null;
      const failed = page.waitForResponse(response => routeKey({ request: () => response.request() }) === key && response.status() === 503);
      failed.catch(() => undefined);
      await button.click();
      if (confirm) await confirmAndSettle(confirm);
      await Promise.race([started, new Promise((_, reject) => setTimeout(() => reject(Error(name + ' mutation was not reached')), 8000))]);
      if (field && !(await field.isDisabled())) throw Error(name + ' accepts new input while its request is pending');
      release();
      await failed;
      const toastRegion=page.getByRole('region',{name:'Notifications',exact:true});
      const toastTitle=toastRegion.getByText(errorTitles[name],{exact:true});
      if(floatingFeedback){
        await toastTitle.first().waitFor();
        await dismissNotification(errorTitles[name]);
        await toastTitle.first().waitFor({state:'hidden'});
      }else await page.locator('[role=alert][aria-live=assertive]').filter({ hasText: errorTitles[name] }).first().waitFor();
      if (field && await field.inputValue() !== retained) throw Error(name + ' discarded its failed draft');
      const retry = page.waitForResponse(response => routeKey({ request: () => response.request() }) === key && response.status() === 503);
      await button.click();
      if (confirm) await confirmAndSettle(confirm);
      await retry;
      if(floatingFeedback) {
        await toastTitle.first().waitFor();
        await toastRegion.getByRole('dialog').filter({hasText:errorTitles[name]}).first().waitFor();
        await dismissNotification(errorTitles[name]);
        await toastTitle.first().waitFor({state:'hidden'});
      }
      else await page.locator('[role=alert][aria-live=assertive]').filter({ hasText: errorTitles[name] }).first().waitFor();
      await button.and(page.locator('button:enabled')).waitFor();
      await settle();
      await button.scrollIntoViewIfNeeded();
      await settle();
      const bounds = await button.boundingBox();
      if (!bounds) throw Error(name + ' has no retry touch target');
      const geometry = await button.evaluate(element => {
        const rect = element.getBoundingClientRect(), x = rect.x + rect.width / 2, y = rect.y + rect.height / 2;
        const hit = document.elementFromPoint(x, y);
        return { x, y, width: innerWidth, height: innerHeight, hitsButton: Boolean(hit && (element === hit || element.contains(hit))) };
      });
      if (!geometry.hitsButton || geometry.x < 0 || geometry.x >= geometry.width || geometry.y < 0 || geometry.y >= geometry.height) throw Error(name + ' retry is not an exposed touch target: ' + JSON.stringify(geometry));
      const touchRetry = page.waitForResponse(response => routeKey({ request: () => response.request() }) === key && response.status() === 503);
      await touch.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: bounds.x + bounds.width / 2, y: bounds.y + bounds.height / 2 }] });
      await touch.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      if (confirm) await confirmAndSettle(confirm);
      await touchRetry;
      await settle();
      await button.scrollIntoViewIfNeeded();
      if (attempts !== 3) throw Error(name + ' did not receive exactly one mouse retry and one touch retry');
      if(floatingFeedback){
        if(await page.locator('[role=alert][aria-live=assertive]').filter({hasText:errorTitles[name]}).count())throw Error(name+' duplicated its toast as an inline alert');
      }else if (await toastRegion.getByText(errorTitles[name], { exact: true }).count()) throw Error(name + ' still presents an obstructing error toast');
      await page.screenshot({ path: `output/playwright/form-recovery-${name}-${await page.evaluate(() => innerWidth)}.png` });
      results.push({ name, width: await page.evaluate(() => innerWidth), attempts, retained, geometry });
    } catch (error) { throw Error(name + '@' + await page.evaluate(() => innerWidth) + ': ' + error.message); }
    finally { await page.unroute('**/api/**', handler); }
  }
  async function verifyProviderCreate(provider, width) {
    const isYouTube = provider === 'youtube';
    const subject = `Created ${provider} at ${width}px`;
    const saveOperation = isYouTube ? 'streams.insertStream' : 'streams.insertZoomMeeting';
    const getOperation = isYouTube ? 'streams.get' : 'streams.getZoomMeeting';
    const createRoute = isYouTube ? '/api/youtube/v3/liveBroadcasts POST' : '/api/zoom/v2/users/me/meetings POST';
    const notificationRoute = `/api/notifications/internal/${isYouTube ? 'stream' : 'meeting'}-created POST`;
    const requested = Promise.withResolvers();
    const notification = Promise.withResolvers();
    let attempt, saved, inserts = 0, providerCreates = 0;
    const handler = async route => {
      const key = routeKey(route);
      const method = route.request().method();
      const input = method === 'POST' ? route.request().postDataJSON()?.input : undefined;
      if (key === 'streams.beginProviderCreateAttempt') {
        attempt = { ...input, workspaceId, stage: 'ready', operation: null, remoteIds: {}, message: null, revision: 1 };
        return route.fulfill({ json: attempt });
      }
      if (key === 'streams.checkpointProviderCreateAttempt') {
        attempt = { ...attempt, ...input, revision: attempt.revision + 1 };
        return route.fulfill({ json: attempt });
      }
      if (key === 'streams.acknowledgeProviderCreateAttempt') return route.fulfill({ json: null });
      if (key === getOperation && input?.id === attempt?.localId) return route.fulfill({ json: saved ?? null });
      if (key === saveOperation) {
        inserts++;
        saved = isYouTube ? { ...stream, id: input.record.id, title: subject } : { ...meeting, id: input.record.id, topic: subject, providerDetailsVerified: true };
        return route.fulfill({ json: null });
      }
      if (key === createRoute) {
        providerCreates++;
        const body = route.request().postDataJSON();
        const record = isYouTube ? { ...body, id: 'yb1' } : { ...body, id: 12345, password: '123', join_url: meeting.joinUrl };
        return route.fulfill({ json: record });
      }
      if (isYouTube && key === '/api/youtube/v3/liveStreams POST') return route.fulfill({ json: { id: 'ys1' } });
      if (isYouTube && key === '/api/youtube/v3/liveBroadcasts/bind POST') return route.fulfill({ json: {} });
      if (isYouTube && key === '/api/youtube/v3/videos GET') return route.fulfill({ json: { items: [{ id: 'yb1', etag: 'video-etag', snippet: { title: subject, categoryId: '22', tags: [] } }] } });
      if (isYouTube && key === '/api/youtube/v3/videos PUT') return route.fulfill({ json: { ...route.request().postDataJSON(), etag: 'updated-video-etag' } });
      if (key !== notificationRoute) return route.fallback();
      requested.resolve();
      await notification.promise;
      return route.fulfill({ status: 503, json: { error: 'Notification dispatch unavailable' } });
    };
    await page.setViewportSize({ width, height: 820 });
    await page.route('**/api/**', handler);
    try {
      await page.goto(origin + '/streams');
      await page.getByRole('button', { name: 'New stream', exact: true }).click();
      if (!isYouTube) await page.getByRole('tab', { name: 'Zoom', exact: true }).click();
      const title = page.getByRole('textbox', { name: isYouTube ? 'Stream title' : 'Meeting topic', exact: true });
      await title.fill(subject);
      if (!isYouTube) {
        await page.getByRole('textbox', { name: 'Start date', exact: true }).fill('2030-12-18');
        await page.getByRole('textbox', { name: 'Start time', exact: true }).fill('12:00');
      }
      const submit = page.getByRole('button', { name: isYouTube ? 'Create stream' : 'Schedule meeting', exact: true });
      const dispatch = page.waitForRequest(request => routeKey({ request: () => request }) === notificationRoute, { timeout: 7000 });
      await Promise.all([submit.click(), dispatch]);
      await requested.promise;
      try { await title.waitFor({ state: 'hidden', timeout: 3000 }); }
      catch { throw Error(`${provider} kept the create dialog open after saving while notification was pending at ${width}px`); }
      await page.getByRole('region', { name: 'Notifications', exact: true }).getByText(isYouTube ? 'Stream created' : 'Meeting scheduled', { exact: true }).waitFor({ timeout: 4000 });
      const createdRow = page.getByText(subject, { exact: true }).first();
      await createdRow.waitFor({ timeout: 4000 });
      const deliveryFailure = page.waitForResponse(response => routeKey({ request: () => response.request() }) === notificationRoute && response.status() === 503, { timeout: 4000 });
      notification.resolve();
      await deliveryFailure;
      await settle();
      if (await title.isVisible() || !await createdRow.isVisible()) throw Error(`${provider} lost its confirmed result after the notification failed`);
      if (inserts !== 1 || providerCreates !== 1) throw Error(`${provider} created more or fewer than one record`);
      results.push({ name: provider + '-create-completes-with-notification-pending', width, inserts, providerCreates });
    } finally {
      notification.resolve();
      await page.unroute('**/api/**', handler);
    }
  }
  async function verifyProviderEdit(kind, width) {
    const isStream = kind === 'stream';
    const original = isStream ? stream : meeting;
    const fieldName = isStream ? 'title' : 'topic';
    const nextTitle = `Updated ${kind} at ${width}px`;
    const updateLabel = isStream ? 'Update stream' : 'Update meeting';
    const createLabel = isStream ? 'Create stream' : 'Schedule meeting';
    const providerUpdate = isStream ? '/api/youtube/v3/liveBroadcasts PUT' : '/api/zoom/v2/meetings/12345 PATCH';
    const localUpdate = isStream ? 'streams.updateStream' : 'streams.updateZoomMeeting';
    const notification = `/api/notifications/internal/${kind}-updated POST`;
    const providerWrites = [], localWrites = [], notices = [];
    let providerTitle = original[fieldName], record = original, releaseUpdate;
    const gate = new Promise(resolve => { releaseUpdate = resolve; });

    async function handleEditRoute(route) {
      const key = routeKey(route);
      // Disable reconciliation on entry while keeping edit and create available.
      if (key === 'workspaces.directory') return route.fulfill({ json: { workspaces: [workspace], memberships: [{ ...membership, role: { ...role, can_delete: false } }] } });
      if (key === providerUpdate) {
        const input = route.request().postDataJSON();
        providerWrites.push(input);
        await gate;
        providerTitle = isStream ? input.snippet.title : input.topic;
        if (isStream) return route.fulfill({ json: { id: 'yb1', snippet: input.snippet } });
        return route.fulfill({ status: 204 });
      }
      if (!isStream && key === '/api/zoom/v2/meetings/12345 GET') return route.fulfill({ json: { id: 12345, topic: providerTitle, agenda: meeting.description, type: 2, start_time: meeting.startTime, duration: meeting.duration, timezone: meeting.timezone, join_url: meeting.joinUrl, password: meeting.password, settings: { waiting_room: true, mute_upon_entry: true, continuous_meeting_chat: { enable: false } } } });
      if (key === localUpdate) {
        const { input } = route.request().postDataJSON();
        localWrites.push(input);
        record = { ...record, [fieldName]: input.record[fieldName], updatedAt: '2026-11-18T00:00:01.123456Z' };
        return route.fulfill({ json: null });
      }
      if (key === (isStream ? 'streams.get' : 'streams.getZoomMeeting')) return route.fulfill({ json: record });
      if (key === (isStream ? 'streams.list' : 'streams.listZoomMeetings')) return route.fulfill({ json: [record] });
      if (key === notification) {
        notices.push(route.request().postDataJSON());
        if (width < 768) return route.fulfill({ status: 503, json: { error: { code: 'unavailable', message: 'Notification service unavailable' } } });
      }
      return route.fallback();
    }

    await page.route('**/api/**', handleEditRoute);
    try {
      await page.setViewportSize({ width, height: 844 });
      await page.goto(origin + '/streams');
      const countBefore = calls.length;
      const itemRole = width < 768 ? 'link' : 'button';
      await page.getByRole(itemRole, { name: new RegExp(original[fieldName]) }).click();
      await page.getByRole('button', { name: `Edit ${kind}`, exact: true }).click();
      const title = page.getByRole('textbox', { name: isStream ? 'Stream title' : 'Meeting topic', exact: true });
      await title.fill(nextTitle);
      const submit = page.getByRole('button', { name: updateLabel, exact: true });
      await submit.evaluate((button, label) => {
        const dialog = button.closest('[role=dialog]');
        if (!dialog) throw Error('Provider editor is missing its dialog');
        const evidence = { dialog, showedCreate: false };
        window.__providerEdit = evidence;
        new MutationObserver(() => {
          if (Array.from(dialog.querySelectorAll('button')).some(control => control.textContent.trim() === label)) evidence.showedCreate = true;
        }).observe(dialog, { childList: true, characterData: true, subtree: true });
      }, createLabel);
      const updating = page.waitForRequest(request => routeKey({ request: () => request }) === providerUpdate);
      await submit.click();
      await updating;
      await page.getByRole('button', { name: 'Updating…', exact: true }).waitFor();
      if (!await title.isDisabled()) throw Error(`${kind} draft accepted changes while saving`);
      releaseUpdate();
      await page.waitForFunction(() => window.__providerEdit.showedCreate || !window.__providerEdit.dialog.isConnected);
      if (await page.evaluate(() => window.__providerEdit.showedCreate)) throw Error(`${kind} switched to ${createLabel} after updating at ${width}px`);
      if (providerWrites.length !== 1 || (isStream && providerWrites[0].id !== stream.youtubeBroadcastId) || providerTitle !== nextTitle
        || localWrites.length !== 1 || localWrites[0].id !== original.id || localWrites[0].expectedUpdatedAt !== original.updatedAt
        || record[fieldName] !== nextTitle) throw Error(`${kind} did not update the original provider and local records once`);
      if (notices.length !== 1 || notices[0][`${kind}Id`] !== original.id) throw Error(`${kind} did not notify for the original record once`);
      if (calls.slice(countBefore).some(key => /^\/api\/(youtube|zoom)\/.* POST$/.test(key) || /^streams\.insert(Stream|ZoomMeeting)$/.test(key))) throw Error(`${kind} edit sent a create request`);
      await page.getByText(nextTitle, { exact: true }).first().waitFor();
      results.push({ name: `${kind}-edit-success`, width, providerUpdates: providerWrites.length, localUpdates: localWrites.length });
    } finally {
      releaseUpdate();
      await page.unroute('**/api/**', handleEditRoute);
    }
  }

  try {
    for (const width of [1440, 390]) {
      for (const kind of ['stream', 'meeting']) await verifyProviderEdit(kind, width);
    }
    for (const width of [390, 320]) {
      await page.setViewportSize({ width, height: 844 });
      await page.goto(origin + '/venue-catalog');
      await page.getByRole('button', { name: 'New venue', exact: true }).click();
      const newVenue = page.getByRole('textbox', { name: 'New venue name', exact: true });
      await newVenue.fill('Retained new venue');
      await probe('venue-create', 'venues.create', page.getByRole('dialog').getByRole('button', { name: 'Add venue', exact: true }), newVenue, undefined, true);
      await page.goto(origin + '/venue-catalog');
      await page.getByRole('button', { name: 'Rename Main Hall', exact: true }).click();
      const venueName = page.getByRole('textbox', { name: 'Venue name for Main Hall', exact: true });
      await venueName.fill('Submitted venue A');
      await probe('venue-rename', 'venues.update', page.getByRole('button', { name: 'Save venue name', exact: true }), venueName, undefined, true);
      for (const kind of ['cancel', 'reject']) {
        await page.goto(origin + '/venues/rec-venue-booking');
        if (kind === 'cancel') {
          await page.getByRole('button', { name: 'More booking actions', exact: true }).click();
          await page.getByRole('menuitem', { name: 'Cancel booking', exact: true }).click();
        } else {
          await page.getByRole('button', { name: 'Reject', exact: true }).click();
        }
        const reason = kind === 'cancel' ? page.getByRole('textbox', { name: 'Cancellation reason', exact: true }) : null;
        if (reason) await reason.fill('Retained cancellation reason');
        await probe('venue-' + kind, 'venueBookings.' + kind, page.getByRole('button', { name: kind === 'cancel' ? 'Cancel booking' : 'Reject booking', exact: true }), reason, undefined, kind === 'cancel');
      }
      await page.goto(origin + '/equipment');
      await openProfile();
      const name = page.getByRole('textbox', { name: 'First name', exact: true });
      await name.fill('Submitted profile A');
      await probe('profile-text', 'users.updateProfile', page.getByRole('button', { name: 'Save', exact: true }), name, undefined, true);
      await page.goto(origin + '/equipment');
      await openProfile();
      await page.locator('input[type="file"][name="avatar"]').setInputFiles('apps/console/public/icons/icon-512.png');
      const zoom = page.getByRole('slider', { name: 'Zoom', exact: true });
      await page.getByRole('button', { name: 'Use photo', exact: true }).and(page.locator('button:enabled')).waitFor();
      await zoom.press('ArrowRight');
      const usePhoto=page.getByRole('button',{name:'Use photo',exact:true});
      await page.evaluate(() => {
        const prototype=HTMLCanvasElement.prototype;
        Object.defineProperty(window,'__mocTestOriginalToBlob',{configurable:true,value:prototype.toBlob});
        prototype.toBlob=function(callback){callback(null)};
      });
      await usePhoto.click();
      await dismissNotification("Couldn't prepare photo");
      await usePhoto.and(page.locator('button:enabled')).waitFor();
      await usePhoto.click();
      await page.getByRole('region',{name:'Notifications',exact:true}).getByRole('dialog').filter({hasText:"Couldn't prepare photo"}).waitFor();
      await dismissNotification("Couldn't prepare photo");
      await page.evaluate(() => {
        HTMLCanvasElement.prototype.toBlob=window.__mocTestOriginalToBlob;
        delete window.__mocTestOriginalToBlob;
      });
      await probe('profile-photo', '/api/storage/uploads POST', page.getByRole('button', { name: 'Use photo', exact: true }), zoom, undefined, true);
      for (const kind of ['stream', 'meeting']) {
        await page.goto(origin + '/streams/' + kind + '/rec-' + kind);
        await page.getByRole('button', { name: 'Edit ' + kind, exact: true }).click();
        const field = page.getByRole('textbox', { name: kind === 'stream' ? 'Stream title' : 'Meeting topic', exact: true });
        await field.fill('Submitted ' + kind + ' A');
        await probe(kind + '-edit', kind === 'stream' ? '/api/youtube/v3/liveBroadcasts PUT' : '/api/zoom/v2/meetings/12345 PATCH', page.getByRole('button', { name: kind === 'stream' ? 'Update stream' : 'Update meeting', exact: true }), field);
      }
      await page.goto(origin + '/account/settings/message-templates/request.created');
      await page.getByRole('button', { name: 'Source', exact: true }).click();
      const template = page.locator('textarea').first();
      await template.fill('Retained template {{title}}');
      await probe('template-save', 'notification-settings.upsertTemplate', page.getByRole('button', { name: 'Save changes', exact: true }), template);
      await page.goto(origin + '/members');
      const email = page.getByRole('textbox', { name: 'Email address to invite', exact: true });
      await email.fill('retained@example.test');
      const inviteRole = page.getByRole('combobox', { name: 'Role for invitation', exact: true });
      await inviteRole.waitFor();
      if ((await inviteRole.innerText()).trim() !== 'Viewer') throw Error('Invitation role does not default to the least privileged role');
      await page.getByText('Viewer', { exact: true }).first().waitFor();
      const inviteRequest = page.waitForRequest(request => routeKey({ request: () => request }) === 'users.invite');
      await probe('invitation-create', 'users.invite', page.getByRole('button', { name: 'Invite', exact: true }), email, undefined, true);
      const invitedInput = (await inviteRequest).postDataJSON().input;
      if (invitedInput.roleId !== 'viewer' || invitedInput.email !== 'retained@example.test') throw Error('Invitation did not send the selected role: ' + JSON.stringify(invitedInput));
      if (await inviteRole.isDisabled()) throw Error('Invitation role stayed locked after the failed request');
      for (const [action, label] of [['resendInvitation', 'Resend'], ['revokeInvitation', 'Revoke']]) {
        await page.goto(origin + '/members');
        const confirmRevoke = label === 'Revoke' ? page.getByRole('alertdialog', { name: 'Revoke invitation?', exact: true }).getByRole('button', { name: 'Revoke', exact: true }) : undefined;
        await probe('invitation-' + label.toLowerCase(), 'users.' + action, page.getByRole('button', { name: label, exact: true }).first(), undefined, confirmRevoke, true);
      }
      partialInviteNext=true;
      await email.fill('partial@example.test');
      await page.getByRole('button', { name: 'Invite', exact: true }).click();
      await page.getByText('The invitation is active. Use Resend below to try email delivery again.', { exact: true }).waitFor();
      if(await email.inputValue()!=='partial@example.test')throw Error('Partial invitation delivery discarded the form draft');
      if(await page.getByRole('region',{name:'Notifications',exact:true}).getByText("Couldn't send invitation",{exact:true}).count())throw Error('Partial invitation delivery was shown as a transient failure');
      await page.screenshot({path:'output/playwright/form-recovery-invitation-partial.png'});
    }
    async function verifyPendingCreations(width) {
      const stamp = '2026-12-15T10:00:00Z';
      const base = { workspaceId, generation: 'fixture-generation', fingerprint: 'pending-fingerprint', notifyDestinations: [], operation: null, remoteIds: {}, revision: 1, createdAt: stamp, updatedAt: stamp };
      const youtubeDraft = { title: 'Pending teammate stream', description: '', privacyStatus: 'unlisted', isForKids: false, scheduledStartTime: '2030-12-18T10:00:00Z', categoryId: '22', tags: [], latencyPreference: 'normal', enableDvr: true, enableEmbed: true, enableAutoStart: false, enableAutoStop: false, playlistId: null };
      const teammate = { ...base, id: 'pending-teammate', localId: 'pending-teammate-local', provider: 'youtube', stage: 'ready', message: 'YouTube did not answer.', draft: youtubeDraft, createdBy: 'rec-teammate', createdByName: 'Sam Teammate' };
      const own = { ...base, id: 'pending-own', localId: 'pending-own-local', provider: 'zoom', stage: 'ready', message: 'Zoom did not answer.', draft: { topic: 'Pending own meeting', description: '', startTime: '2030-12-19T09:00:00Z', duration: 45, timezone: 'UTC', recurrenceType: 'none', recurrenceInterval: null, recurrenceDays: null, waitingRoom: true, muteOnEntry: true, continuousChat: false }, createdBy: user.id, createdByName: 'Recovery Reviewer' };
      const busy = { ...base, id: 'pending-busy', localId: 'pending-busy-local', provider: 'youtube', stage: 'creating', message: null, updatedAt: new Date().toISOString(), draft: { ...youtubeDraft, title: 'Pending busy stream' }, createdBy: 'rec-teammate', createdByName: 'Sam Teammate' };
      let saved, inserts = 0, providerCreates = 0;
      const callStart = calls.length;
      const group = page.getByRole('region', { name: 'Pending creations', exact: true });
      const retryHandler = async route => {
        const key = routeKey(route);
        const method = route.request().method();
        const input = method === 'POST' ? route.request().postDataJSON()?.input : undefined;
        if (key === 'streams.beginProviderCreateAttempt') return route.fulfill({ json: { ...teammate, ...input, workspaceId } });
        if (key === 'streams.checkpointProviderCreateAttempt') return route.fulfill({ json: { ...teammate, ...input, workspaceId, revision: input.revision + 1 } });
        if (key === 'streams.get' && input?.id === teammate.localId) return route.fulfill({ json: saved ?? null });
        if (key === 'streams.insertStream') {
          inserts++;
          saved = { ...stream, id: input.record.id, title: youtubeDraft.title };
          return route.fulfill({ json: null });
        }
        if (key === '/api/youtube/v3/liveBroadcasts POST') {
          providerCreates++;
          return route.fulfill({ json: { ...route.request().postDataJSON(), id: 'yb1' } });
        }
        if (key === '/api/youtube/v3/liveStreams POST') return route.fulfill({ json: { id: 'ys1' } });
        if (key === '/api/youtube/v3/liveBroadcasts/bind POST') return route.fulfill({ json: {} });
        if (key === '/api/youtube/v3/videos GET') return route.fulfill({ json: { items: [{ id: 'yb1', etag: 'video-etag', snippet: { title: youtubeDraft.title, categoryId: '22', tags: [] } }] } });
        if (key === '/api/youtube/v3/videos PUT') return route.fulfill({ json: { ...route.request().postDataJSON(), etag: 'updated-video-etag' } });
        return route.fallback();
      };
      async function assertFitsViewport() {
        const overflow = await page.evaluate(() => {
          const wide = document.documentElement.scrollWidth - innerWidth;
          const clipped = Array.from(document.querySelectorAll('button')).filter(button => button.textContent.trim() && button.getBoundingClientRect().width && (button.getBoundingClientRect().left < 0 || button.getBoundingClientRect().right > innerWidth)).map(button => button.textContent.trim());
          return { wide, clipped };
        });
        if (overflow.wide > 0 || overflow.clipped.length) throw Error(`Pending creations overflow the ${width}px viewport: ${JSON.stringify(overflow)}`);
      }

      await page.setViewportSize({ width, height: 844 });
      pendingAttempts = [teammate, own, busy];
      acknowledged.length = 0;
      await page.route('**/api/**', retryHandler);
      try {
        await page.goto(origin + '/streams');
        await group.waitFor();
        await group.getByText('Pending teammate stream', { exact: true }).waitFor();
        await group.getByText('Pending own meeting', { exact: true }).waitFor();
        const groupText = await group.innerText();
        if (!groupText.includes('Sam Teammate')) throw Error('A creation from another member does not say who started it: ' + groupText);
        if (groupText.includes('Recovery Reviewer')) throw Error('The viewer\'s own creation is labelled with their own name: ' + groupText);
        if (!groupText.includes('YouTube') || !groupText.includes('Zoom') || !groupText.includes('18 Dec 2030')) throw Error('A pending creation omits its provider or start time: ' + groupText);
        await group.getByText('Creating…', { exact: true }).waitFor();
        if (await group.getByText('Not created', { exact: true }).count() !== 2) throw Error('Failed creations are not marked Not created');
        const buttons = group.getByRole('button', { name: 'Retry', exact: true });
        if (await buttons.count() !== 3 || await group.locator('button:disabled', { hasText: 'Retry' }).count() !== 1) throw Error('Only the creation in progress should have Retry disabled');
        await assertFitsViewport();
        await page.screenshot({ path: `output/playwright/form-recovery-pending-creations-${width}.png` });

        await group.getByRole('button', { name: 'Dismiss', exact: true }).nth(1).click();
        const dialog = page.getByRole('alertdialog', { name: 'Dismiss this creation?', exact: true });
        await dialog.getByText('Pending own meeting', { exact: false }).waitFor();
        await dialog.getByRole('button', { name: 'Dismiss', exact: true }).click();
        await dialog.waitFor({ state: 'hidden' });
        await group.getByText('Pending own meeting', { exact: true }).waitFor({ state: 'hidden' });
        if (!acknowledged.includes(own.id)) throw Error('Dismiss did not acknowledge the saved creation');
        if (calls.slice(callStart).some(key => /^\/api\/(youtube|zoom)\/.* POST$/.test(key))) throw Error('Dismiss created something on the provider');

        pendingAttempts = pendingAttempts.filter(attempt => attempt.id !== busy.id);
        await group.getByRole('button', { name: 'Retry', exact: true }).first().click();
        await page.getByRole('region', { name: 'Notifications', exact: true }).getByText('Stream created', { exact: true }).waitFor();
        await group.waitFor({ state: 'hidden' });
        if (providerCreates !== 1 || inserts !== 1 || !acknowledged.includes(teammate.id)) throw Error(`Retry did not finish the saved creation once: ${JSON.stringify({ providerCreates, inserts, acknowledged })}`);
        await page.getByText('Pending teammate stream', { exact: true }).first().waitFor();
        results.push({ name: 'pending-creations-retry-dismiss', width, providerCreates, inserts, acknowledged: [...acknowledged] });
      } finally {
        await page.unroute('**/api/**', retryHandler);
      }

      const viewerHandler = async route => routeKey(route) === 'workspaces.directory'
        ? route.fulfill({ json: { workspaces: [workspace], memberships: [{ ...membership, role: viewerRole }] } })
        : route.fallback();
      const viewerStart = calls.length;
      pendingAttempts = [teammate];
      await page.route('**/api/**', viewerHandler);
      try {
        await page.goto(origin + '/streams');
        await page.getByText('Recovery stream', { exact: true }).first().waitFor();
        await settle();
        if (await group.count()) throw Error('A member who cannot create sees pending creations');
        if (calls.slice(viewerStart).includes('streams.listProviderCreateAttempts')) throw Error('A member who cannot create loaded pending creations');
        results.push({ name: 'pending-creations-hidden-from-viewers', width });
      } finally {
        await page.unroute('**/api/**', viewerHandler);
      }
    }
    for (const width of [1280, 390, 320]) await verifyPendingCreations(width);
    async function verifyPastStartIsCaughtLocally() {
      const callStart = calls.length;
      await page.setViewportSize({ width: 390, height: 844 });
      await page.goto(origin + '/streams');
      await page.getByRole('button', { name: 'New stream', exact: true }).click();
      await page.getByRole('textbox', { name: 'Stream title', exact: true }).fill('Starts in the past');
      await page.getByRole('textbox', { name: 'Scheduled start date', exact: true }).fill('2020-01-01');
      await page.getByRole('textbox', { name: 'Scheduled start time', exact: true }).fill('09:00');
      await page.getByRole('button', { name: 'Create stream', exact: true }).click();
      await page.getByText('Choose a future start time.', { exact: true }).waitFor();
      if (await page.getByRole('button', { name: 'Create stream', exact: true }).isDisabled()) throw Error('A past start time silently disabled Create');
      const sent = calls.slice(callStart).filter(key => /^\/api\/youtube\/.* POST$/.test(key) || key === 'streams.beginProviderCreateAttempt');
      if (sent.length) throw Error('A past start time was sent before it was checked: ' + sent.join(', '));
      results.push({ name: 'past-start-caught-before-sending' });
    }
    await verifyPastStartIsCaughtLocally();
    pendingAttempts = [];
    for (const width of [1280, 320]) {
      for (const provider of ['youtube', 'zoom']) await verifyProviderCreate(provider, width);
    }
  } finally { await touch.detach(); }
  if (missing.length || pageErrors.length) throw Error(JSON.stringify({ missing, pageErrors }));
  return { results, missing, pageErrors };
}
