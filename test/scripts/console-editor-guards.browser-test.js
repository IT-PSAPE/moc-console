// Build console and start node test/scripts/serve-browser-preview.mjs, then:
// playwright-cli -s=console-quality open http://127.0.0.1:5188
// playwright-cli -s=console-quality run-code --filename test/scripts/console-editor-guards.browser-test.js
// All API traffic is intercepted. Unexpected operations fail; no live writes occur.
async (page) => {
  const origin = new URL(page.url()).origin;
  if (!/^http:\/\/127\.0\.0\.1:\d+$/.test(origin)) throw new Error('Use an isolated loopback preview.');
  page.removeAllListeners('dialog');
  page.on('dialog', dialog => dialog.accept());
  const user = { id: 'audit-user', email: 'audit@example.test', name: 'Craig', surname: 'Reviewer', emailVerified: true, image: null };
  const role = { id: 'audit-admin', name: 'Admin', can_create: true, can_read: true, can_update: true, can_delete: true, can_manage_roles: true };
  const assignee = { id: 'audit-assignee', email: 'reese@example.test', name: 'Reese', surname: 'Camera', avatarUrl: null, duty: '' };
  let requestAssignees = [];
  const assigneeWrites = [];
  const equipment = [{ id: 'audit-camera', name: 'Sony FX3 cinema camera', serialNumber: 'FX3-001', category: 'camera', status: 'available', location: 'Media cupboard', lastActiveDate: new Date().toISOString(), bookedBy: null, thumbnail: null, updatedAt: '2026-11-18T00:00:00.123456Z' }];
  const requests = [{ id: 'audit-request', title: 'Sunday service livestream', status: 'not_started', category: 'video', categoryName: 'Video', createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(), dueDate: new Date(Date.now() + 3600000).toISOString(), requestedBy: 'Worship team', who: 'Media volunteers', what: 'Stream the morning service', when: 'Sunday morning', where: 'Main auditorium', why: 'Remote congregation', how: 'Use production cameras', flow: '' }];
  const checklists = [{ id: 'audit-checklist', kind: 'instance', name: 'Sunday production checks', description: 'Prepare the room and production desk.', items: [], sections: [{ id: 'audit-section', name: 'Before service', items: [{ id: 'audit-check', label: 'Check camera batteries', checked: false }, { id: 'audit-audio', label: 'Check audio levels', checked: false }] }], createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() }];
  const bookings = [{ id: 'audit-booking', trackingCode: 'AUDIT123', title: 'Sunday camera kit', bookedBy: 'Media team', checkedOutDate: new Date().toISOString(), expectedReturnAt: new Date(Date.now() + 86400000).toISOString(), returnedDate: null, duration: '1 day', status: 'booked', items: [{ id: 'audit-booking-item', equipmentId: equipment[0].id, equipmentName: equipment[0].name, serialNumber: equipment[0].serialNumber, equipmentCategory: 'camera', equipmentThumbnail: null }], createdAt: new Date().toISOString(), updatedAt: '2026-11-18T00:00:00.123456Z' }];
  equipment.push({ ...equipment[0], id: 'audit-camera2', name: 'Second camera', serialNumber: 'CAM002' });
  bookings.push({ ...bookings[0], id: 'audit-booking2', title: 'Second booking', bookedBy: 'Other team' });
  const missing = new Set();
  const pageErrors = [];
  page.removeAllListeners('pageerror');
  page.on('pageerror', error => pageErrors.push(error.message));
  let failEquipmentSave = false;
  const failingWrites = new Set();
  let failSession = false;
  let failRefresh = false;
  let conflictRequestSave = true;
  let requestSaveAttempts = 0;
  let conflictBookingSave = true;
  let bookingSaveAttempts = 0;
  let holdChecklistSave = false;
  let releaseChecklistSave;
  const checklistWrites = [];
  const sourceWorkspace = {id:'audit-workspace',name:'Media team',slug:'media-team',description:null};
  const secondWorkspace = {id:'second-workspace',name:'Second team',slug:'second-team',description:null};
  const workspaceWrites = [];
  let rejectWorkspaceUpdate = false;
  let workspaceUpdatePause;
  const empty = new Set(['requests.listArchived','venues.list','venues.listEvents','venueBookings.list','streams.list','streams.listZoomMeetings', 'streams.listProviderCreateAttempts','overview.scheduledMessages','users.withRoles','users.invitations','users.memberTypes','broadcasts.list','telegram.listGroups','notification-settings.templates','notification-settings.telegramGroups']);
  await page.unrouteAll({behavior:'wait'});
  await page.route('**/api/**', async route => {
    const path = new URL(route.request().url()).pathname;
    if (path === '/api/auth/get-session' && failSession) return route.fulfill({ status: 502, json: { error: { code: 'unavailable', message: 'Temporarily unavailable' } } });
    if (path === '/api/auth/get-session') return route.fulfill({ json: { session: { id: 'audit-session', userId: user.id, expiresAt: '2099-01-01T00:00:00Z' }, user } });
    if (path === '/api/notifications/assignment') return route.fulfill({ json: { ok: true } });
    if (!path.startsWith('/api/platform/')) { missing.add(path); return route.fulfill({ status: 404, json: { error: { code: 'fixture_missing', message: path } } }); }
    const { operation, input } = route.request().postDataJSON();
    const commandWorkspace = route.request().headers()['x-moc-workspace'];
    const key = `${path.split('/').pop()}.${operation}`;
    if (failingWrites.has(key)) return route.fulfill({status: 503, json: {error: {code:'unavailable',message:'Try saving these details again.'}}});
    let json;
    if (key === 'users.getProfile') json = { ...user, avatarUrl: null, telegramChatId: null, currentDuty: null, statusMessage: null };
    else if (key === 'users.getPreferences') json = { defaultCalendarView: 'week', overviewItemKinds: ['request','equipment','venue','stream','message'] };
    else if (key === 'workspaces.directory') json = { workspaces: [sourceWorkspace,secondWorkspace], memberships: [{workspaceId:sourceWorkspace.id,userId:user.id,role},{workspaceId:secondWorkspace.id,userId:user.id,role}] };
    else if (key === 'workspaces.update') {
      if (commandWorkspace !== sourceWorkspace.id) throw new Error('Workspace name saved in the wrong scope');
      workspaceWrites.push(input.name);
      if (rejectWorkspaceUpdate) return route.fulfill({status:503,json:{error:{code:'unavailable',message:'Retry updating the workspace name.'}}});
      if (workspaceUpdatePause) await workspaceUpdatePause;
      sourceWorkspace.name = input.name;
      json = sourceWorkspace;
    }
    else if (key === 'dailyQuotes.getDaily') json = { quote: null, date: '2026-11-09', timezone: 'Africa/Johannesburg', overridden: false };
    else if (key === 'equipment.list') {
      if (failRefresh) return route.fulfill({ status: 503, json: { error: { code: 'unavailable', message: 'Try again' } } });
      json = equipment;
    }
    else if (key === 'equipment.getById') json = equipment.find(item => item.id === input.id) ?? null;
    else if (key === 'equipment.update') {
      if ('bookedBy' in input.equipment || input.equipment.updatedAt !== equipment[0].updatedAt) throw new Error('Equipment write leaked a read-only field or lost its version');
      if (failEquipmentSave) return route.fulfill({ status: 503, json: { error: { code: 'unavailable', message: 'Please retry your change.' } } });
      equipment[0] = { ...equipment[0], ...input.equipment, updatedAt: '2026-11-18T00:00:01.123456Z' };
      json = equipment[0];
    }
    else if (key === 'requests.list') json = commandWorkspace === 'second-workspace' ? [] : requests;
    else if (key === 'requests.getById') json = commandWorkspace === 'second-workspace' ? null : requests.find(item => item.id === input.id) ?? null;
    else if (key === 'requests.listAssignees') json = commandWorkspace === sourceWorkspace.id && requests[0] && requestAssignees.length ? { [requests[0].id]: requestAssignees } : {};
    else if (key === 'users.requestAssignees') json = commandWorkspace === sourceWorkspace.id && input.requestId === requests[0]?.id ? requestAssignees : [];
    else if (key === 'users.all') json = [assignee, user];
    else if (key === 'requests.addAssignee' || key === 'requests.removeAssignee') {
      assigneeWrites.push({ operation, input, workspace: commandWorkspace });
      if (operation === 'addAssignee' && role.can_create) { requestAssignees = [assignee]; json = true; }
      else if (operation === 'removeAssignee' && role.can_delete) { requestAssignees = []; json = null; }
      else return route.fulfill({ status: 403, json: { error: { code: 'forbidden' } } });
    }
    else if (key === 'requests.save') {
      requestSaveAttempts += 1;
      if (conflictRequestSave) {
        conflictRequestSave = false;
        requests[0] = { ...requests[0], status: 'in_progress', what: 'New server description', updatedAt: '2099-01-01T00:00:00.123456Z' };
        return route.fulfill({ status: 409, json: { error: { code: 'stale_request', message: 'This request changed elsewhere.' } } });
      }
      if (input.request.updatedAt !== requests[0].updatedAt || input.request.what !== 'New server description' || input.request.status !== 'in_progress') {
        throw new Error('Conflict retry overwrote a newer server field or used a stale version');
      }
      requests[0] = { ...input.request, updatedAt: '2099-01-01T00:00:01.123456Z' };
      json = requests[0];
    }
    else if (key === 'requests.listCategories') json = [{ id: 'video', key: 'video', name: 'Video', description: null, active: true }];
    else if (key === 'checklists.list') json = checklists;
    else if (key === 'checklists.getById') json = checklists.find(item => item.id === input.id) ?? null;
    else if (key === 'checklists.save') {
      checklistWrites.push(input.checklist);
      if (holdChecklistSave) {
        holdChecklistSave = false;
        await new Promise(resolve => { releaseChecklistSave = resolve; });
      }
      checklists[0] = { ...input.checklist, updatedAt: new Date().toISOString() };
      json = checklists[0];
    }
    else if (key === 'bookings.list') json = bookings;
    else if (key === 'bookings.getById') json = bookings.find(item => item.id === input.id) ?? null;
    else if (key === 'bookings.update') {
      bookingSaveAttempts += 1;
      if (conflictBookingSave) {
        conflictBookingSave = false;
        bookings[0] = { ...bookings[0], status: 'checked_out', checkedOutDate: '2026-11-18T00:30:00.123456Z', updatedAt: '2026-11-18T00:30:01.123456Z' };
        return route.fulfill({ status: 409, json: { error: { code: 'stale_booking', message: 'This booking changed elsewhere.' } } });
      }
      if (input.booking.updatedAt !== bookings[0].updatedAt || input.booking.status !== 'checked_out' || input.booking.checkedOutDate !== bookings[0].checkedOutDate) {
        throw new Error('A stale booking retry overwrote the actual checkout');
      }
      bookings[0] = { ...bookings[0], ...input.booking, updatedAt: '2026-11-18T00:30:02.123456Z' };
      json = bookings[0];
    }
    else if (key === 'users.availableRoles') json = [role];
    else if (key === 'users.checklistAssignees') json = { members: [], items: {} };
    else if (key === 'discussion.listComments' || key === 'discussion.listActivity') json = { items: [], nextCursor: null };
    else if (key === 'notification-settings.get') json = { workspaceId: 'audit-workspace', timezone: 'Africa/Johannesburg', dateFormat: 'day-month-year-time', autoArchiveCompletedRequestsDays: 7, autoArchiveReturnedBookingsDays: 7 };
    else if (key === 'streams.getYouTubeConnection' || key === 'streams.getZoomConnection') json = null;
    else if (empty.has(key)) json = [];
    else { missing.add(key); return route.fulfill({ status: 500, json: { error: { code: 'fixture_missing', message: key } } }); }
    return route.fulfill({ json });
  });

  const results=[];
  function check(value, message) { if (!value) throw new Error(message); }
  const prompt = page.getByRole('dialog', { name:'Unsaved changes', exact:true });
  const accountMenu = page.getByRole('button',{name:/^Account menu for/});
  const switchSuccess = page.getByText('Workspace switched',{exact:true});
  async function selectSecondWorkspace() {
    await accountMenu.click();
    await page.getByRole('menuitem',{name:'Second team',exact:true}).click();
  }
  async function approveWorkspaceSwitch(approval) {
    await Promise.all([switchSuccess.waitFor(),approval.click()]);
    await page.getByRole('button',{name:/^Account menu for.*Current workspace: Second team/}).waitFor();
  }
  async function openSettings() {
    await accountMenu.click();
    await page.getByRole('menuitem',{name:'Settings',exact:true}).click();
    await page.waitForURL('**/account/settings');
  }
  await page.setViewportSize({width:390,height:844});
  await page.evaluate(()=>localStorage.setItem('currentWorkspaceId','audit-workspace'));
  await page.goto(`${origin}/equipment?selected=audit-camera`);
  const mobileEquipmentDialog = page.getByRole('dialog',{name:'Equipment details',exact:true});
  await mobileEquipmentDialog.waitFor();
  check(await mobileEquipmentDialog.evaluate(dialog=>dialog.contains(document.activeElement)),'Opening the detail drawer on a phone did not move focus into it');
  await page.keyboard.press('Escape');
  await mobileEquipmentDialog.waitFor({state:'hidden'});

  await page.setViewportSize({width:1440,height:1000});
  await page.evaluate(()=>localStorage.setItem('currentWorkspaceId','audit-workspace'));
  await page.goto(`${origin}/equipment`);
  await page.getByRole('button', {name:/^Sony FX3 cinema camera/}).click();
  const location = page.locator('input[name="equipment-location"]');
  await location.fill('Unsaved selection edit');
  await page.getByRole('button', {name:/^Second camera/}).click();
  await prompt.waitFor();
  check((await location.inputValue())==='Unsaved selection edit','Selection erased draft');
  await prompt.getByRole('button',{name:'Cancel',exact:true}).click();
  await prompt.waitFor({state:'hidden'});
  check(page.url().includes('selected=audit-camera'),'Cancel changed selection');
  await page.getByRole('button', {name:/^Second camera/}).click();
  await prompt.getByRole('button',{name:'Discard',exact:true}).click();
  await page.waitForURL('**selected=audit-camera2');
  await page.getByRole('button', {name:/^Sony FX3 cinema camera/}).click();
  await page.waitForURL('**selected=audit-camera');
  await page.getByRole('region',{name:'Equipment details',exact:true}).getByText('Sony FX3 cinema camera',{exact:true}).waitFor();
  await location.fill('Responsive persistent draft');
  await page.setViewportSize({width:390,height:844});
  await page.getByRole('dialog',{name:'Equipment details',exact:true}).waitFor();
  check((await location.inputValue())==='Responsive persistent draft','Responsive transition lost draft');
  check(await location.evaluate(element=>element===document.activeElement),'Responsive transition did not preserve focus on the active editor field');
  await page.keyboard.press('Escape');
  await prompt.waitFor();
  check((await location.inputValue())==='Responsive persistent draft','Escape erased draft');
  await page.screenshot({path:'output/playwright/console-editor-guards-phone.png',animations:'disabled'});
  await page.keyboard.press('Escape');
  await prompt.waitFor({state:'hidden'});
  check((await location.inputValue())==='Responsive persistent draft','Escape on the guard erased the editor draft');
  check(await location.evaluate(element=>element===document.activeElement),'Closing the discard guard did not restore focus to the initiating field');
  await page.keyboard.press('Escape');
  await prompt.waitFor();
  await prompt.getByRole('button',{name:'Cancel',exact:true}).click();
  await prompt.waitFor({state:'hidden'});
  check(await location.evaluate(element=>element===document.activeElement),'Cancel did not restore focus to the initiating field');
  await page.getByRole('button',{name:'Open full page',exact:true}).click();
  await prompt.getByRole('button',{name:'Discard',exact:true}).click();
  await page.waitForURL('**/equipment/audit-camera');
  results.push({id:'Q043-Q044-Q095-equipment',pass:true,url:page.url()});

  // Turning a phone upright swaps the detail pane for a sheet. A dialog that is already open must stay in front of it.
  await page.setViewportSize({width:844,height:390});
  await page.goto(`${origin}/equipment?selected=audit-camera`);
  await location.fill('Rotated draft');
  await page.getByRole('button',{name:'Close equipment',exact:true}).click();
  await prompt.waitFor();
  for (const size of [{width:390,height:844},{width:844,height:390},{width:390,height:844}]) {
    await page.setViewportSize(size);
    await page.waitForFunction(()=>document.activeElement?.closest('[role="dialog"]')?.textContent.startsWith('Unsaved changes'));
    await prompt.getByRole('button',{name:'Cancel',exact:true}).click({trial:true});
  }
  await prompt.getByRole('button',{name:'Cancel',exact:true}).click();
  await prompt.waitFor({state:'hidden'});
  check((await location.inputValue())==='Rotated draft','Turning the phone lost the draft');
  results.push({id:'rotation-keeps-dialog-in-front',pass:true});

  await page.setViewportSize({width:1440,height:1000});
  await page.goto(`${origin}/requests`);
  await page.getByRole('button',{name:/^Sunday service livestream/}).click();
  await page.getByRole('textbox',{name:'Requested by',exact:true}).fill('Navigation draft');
  await page.getByRole('button',{name:'Work',exact:true}).click();
  await prompt.waitFor();
  await prompt.getByRole('button',{name:'Cancel',exact:true}).click();
  await prompt.waitFor({state:'hidden'});
  check((await page.getByRole('textbox',{name:'Requested by',exact:true}).inputValue())==='Navigation draft','Request cancel lost draft');
  await page.getByRole('button',{name:'Work',exact:true}).click();
  await prompt.getByRole('button',{name:'Discard',exact:true}).click();
  await page.waitForURL(url=>url.pathname==='/work');
  results.push({id:'Q094-request-router',pass:true});

  await page.goto(`${origin}/requests/audit-request`);
  await page.getByRole('textbox',{name:'Requested by',exact:true}).fill('Workspace draft');
  await selectSecondWorkspace();
  await prompt.waitFor();
  check((await page.evaluate(()=>localStorage.getItem('currentWorkspaceId')))==='audit-workspace','Scope changed before approval');
  check(!(await switchSuccess.isVisible()),'Workspace switch announced before approval');
  await prompt.getByRole('button',{name:'Cancel',exact:true}).click();
  await prompt.waitFor({state:'hidden'});
  check((await page.getByRole('textbox',{name:'Requested by',exact:true}).inputValue())==='Workspace draft','Workspace cancel lost draft');
  check(!(await switchSuccess.isVisible()),'Cancelled switch announced success');
  check((await page.evaluate(()=>localStorage.getItem('currentWorkspaceId')))==='audit-workspace','Cancelled switch changed scope');
  await selectSecondWorkspace();
  await approveWorkspaceSwitch(prompt.getByRole('button',{name:'Discard',exact:true}));
  check((await page.evaluate(()=>localStorage.getItem('currentWorkspaceId')))==='second-workspace','Approved workspace did not switch');
  results.push({id:'Q247-HCON20-workspace-switch',pass:true,url:page.url()});

  await page.evaluate(()=>localStorage.setItem('currentWorkspaceId','audit-workspace'));
  await page.goto(`${origin}/work`);
  await openSettings();
  await page.getByRole('textbox',{name:'Workspace name',exact:true}).waitFor();
  const workspaceName = page.locator('input[name="workspace-name"]');
  const workLink = page.getByRole('button',{name:'Work',exact:true});
  const cancelChanges = prompt.getByRole('button',{name:'Cancel',exact:true});
  const discardChanges = prompt.getByRole('button',{name:'Discard',exact:true});
  const workspaceStatus = page.getByRole('status').filter({hasText:/^(Saving…|Saved|Couldn.t save)/});
  await workspaceName.fill('  ');
  await workspaceName.press('Tab');
  await page.getByRole('alert').filter({hasText:'Enter a workspace name.'}).waitFor();
  check(workspaceWrites.length===0,'A blank workspace name was sent to the server');
  await workLink.click();
  await cancelChanges.click();
  await prompt.waitFor({state:'hidden'});
  check((await workspaceName.inputValue())==='  ' && new URL(page.url()).pathname==='/account/settings','Invalid draft was lost when navigation was cancelled');
  await page.evaluate(()=>window.history.back());
  await discardChanges.click();
  await page.waitForURL(url=>url.pathname==='/work');
  await openSettings();
  check((await workspaceName.inputValue())==='Media team' && workspaceWrites.length===0,'Discarding the draft changed the saved name');

  await workspaceName.fill('Updated on Enter');
  await workspaceName.press('Enter');
  await workspaceStatus.filter({hasText:'Saved'}).waitFor();
  check(sourceWorkspace.name==='Updated on Enter' && workspaceWrites.length===1,'Enter did not autosave the workspace name');
  check(!(await page.getByRole('button',{name:'Save changes',exact:true}).count()),'Settings still offer an explicit Save changes button');

  rejectWorkspaceUpdate = true;
  await workspaceName.fill('Renamed media team');
  await workspaceName.press('Tab');
  await workspaceStatus.filter({hasText:'Couldn'}).waitFor();
  check(workspaceWrites.length===2 && (await workspaceName.inputValue())==='Renamed media team','Failed autosave lost the settings draft');
  await page.screenshot({path:'output/playwright/console-workspace-name-save-failure.png',animations:'disabled'});
  rejectWorkspaceUpdate = false;
  await page.getByRole('button',{name:'Retry',exact:true}).click();
  await workspaceStatus.filter({hasText:'Saved'}).waitFor();
  check(sourceWorkspace.name==='Renamed media team' && workspaceWrites.length===3,'Retry did not save the retained workspace name');
  results.push({id:'Q250-workspace-name-navigation',pass:true,url:page.url(),writes:workspaceWrites.length});

  await page.evaluate(()=>localStorage.setItem('currentWorkspaceId','audit-workspace'));
  role.can_create=false;role.can_update=false;role.can_delete=false;role.can_manage_roles=false;role.name='Viewer';
  await page.goto(`${origin}/equipment/audit-camera`);
  check(await location.isDisabled(),'Viewer equipment editable');
  check((await page.getByRole('button',{name:'Delete equipment',exact:true}).count())===0,'Viewer equipment delete');
  await page.goto(`${origin}/equipment`);
  check((await page.getByRole('button',{name:'Add equipment',exact:true}).count())===0,'Viewer equipment create');
  await page.goto(`${origin}/requests/audit-request`);
  await page.getByRole('button',{name:'Edit Request title',exact:true}).waitFor();
  check(await page.getByRole('button',{name:'Edit Request title',exact:true}).isDisabled(),'Viewer request title editable');
  check((await page.getByRole('textbox',{name:'Requested by',exact:true}).count())===0,'Viewer requester editable');
  check((await page.getByRole('button',{name:'More request actions',exact:true}).count())===0,'Viewer request mutations');
  await page.getByText('No assignees', { exact: true }).waitFor();
  check(await page.getByRole('button', { name: /^(Assign request members|Manage request assignees)$/ }).count() === 0, 'Viewer assignees have an action');
  await page.goto(`${origin}/bookings/audit-booking`);
  await page.getByRole('textbox',{name:'Booked by',exact:true}).waitFor();
  check(await page.getByRole('textbox',{name:'Booked by',exact:true}).isDisabled(),'Viewer booking editable');
  check((await page.getByRole('button',{name:'Delete booking',exact:true}).count())===0,'Viewer booking delete');
  results.push({id:'Q063-viewer',pass:true});

  for (const [surface, width] of [['page', 1440], ['drawer', 390]]) {
    await page.setViewportSize({ width, height: 844 });
    async function openRequest() {
      await page.goto(`${origin}/requests${surface === 'page' ? '/audit-request' : '?selected=audit-request'}`);
    }
    const assign = page.getByRole('button', { name: 'Assign request members', exact: true });
    const manage = page.getByRole('button', { name: 'Manage request assignees', exact: true });
    const search = page.getByRole('textbox', { name: 'Search members', exact: true });
    const remove = page.getByRole('button', { name: 'Remove Reese Camera', exact: true });

    requestAssignees = [assignee];
    role.can_update = true;
    await openRequest();
    await page.getByRole('button', { name: 'View 1 assignee', exact: true }).click();
    const preview = page.getByRole('dialog', { name: 'Assigned members', exact: true });
    await preview.getByText('Reese Camera', { exact: true }).waitFor();
    check(await preview.getByRole('button', { name: /^Remove/ }).count() === 0, 'Update-only role can remove an assignee in the preview');
    check(await assign.count() === 0 && await manage.count() === 0, 'Update-only role can act on assignees');
    await page.getByRole('button', { name: 'Edit Request title', exact: true }).waitFor();
    check(await page.getByRole('button', { name: 'Edit Request title', exact: true }).isEnabled(), 'Update-only role cannot edit request fields');

    requestAssignees = [];
    role.can_update = false;
    role.can_create = true;
    await openRequest();
    const detailUrl = page.url();
    await assign.press('Enter');
    await search.fill('Reese');
    await page.getByRole('button', { name: /Reese Camera$/ }).press('Enter');
    await page.getByText('Assigned', { exact: true }).waitFor();
    await page.getByRole('listitem').getByText('Reese Camera', { exact: true }).waitFor();
    check(await remove.count() === 0, 'Create-only role can remove members');
    await page.keyboard.press('Escape');
    await search.waitFor({ state: 'hidden' });
    check(page.url() === detailUrl, 'Closing the assignee picker closed the request detail');
    await assign.getByText('1 assignee', { exact: true }).waitFor();
    await page.waitForFunction(() => document.activeElement?.getAttribute('aria-label') === 'Assign request members');

    role.can_create = false;
    role.can_delete = true;
    await openRequest();
    await manage.press('Enter');
    await remove.waitFor();
    check(await assign.count() === 0 && await search.count() === 0, 'Delete-only role can add members');
    await remove.press('Enter');
    const emptyPicker = page.getByRole('dialog', { name: surface === 'drawer' ? 'Assigned members' : '' }).getByText('No assignees', { exact: true });
    await emptyPicker.waitFor();
    await page.keyboard.press('Escape');
    await emptyPicker.waitFor({ state: 'hidden' });
    check(page.url() === detailUrl, 'Closing the remove-only picker closed the request detail');
    await manage.getByText('No assignees', { exact: true }).waitFor();
    await page.waitForFunction(() => document.activeElement?.getAttribute('aria-label') === 'Manage request assignees');
    role.can_delete = false;
  }
  check(assigneeWrites.map(write => write.operation).join(',') === 'addAssignee,removeAssignee,addAssignee,removeAssignee', 'Unexpected request assignee writes');
  check(assigneeWrites.every(write => write.workspace === sourceWorkspace.id && write.input.requestId === requests[0].id && write.input.userId === assignee.id), 'Request assignee write targeted the wrong workspace, request or member');
  results.push({ id: 'Q254-request-assignee-permissions', pass: true });

  check(pageErrors.length===0,JSON.stringify(pageErrors));
  check(missing.size===0,JSON.stringify([...missing]));
  role.can_create=true;role.can_update=true;role.can_delete=true;role.can_manage_roles=true;role.name='Admin';

  let equipmentSaveAttempts=0;
  let releaseEquipmentSave;
  const equipmentSaveHeld=new Promise(resolve=>{releaseEquipmentSave=resolve;});
  let holdRequestSave=false;
  let releaseSave;
  let saveCaptured;
  let captureSave;
  let statusWrites=0;
  let deleteWrites=0;
  let saveWrites=0;
  await page.route('**/api/notifications/**',route=>route.fulfill({json:{ok:true}}));
  await page.route('**/api/platform/equipment',async route=>{
    const {operation,input}=route.request().postDataJSON();
    if(operation!=='update')return route.fallback();
    equipmentSaveAttempts++;
    if(equipmentSaveAttempts===1) {
      await equipmentSaveHeld;
      return route.fulfill({status:503,json:{error:{code:'unavailable',message:'Retry this saved destination'}}});
    }
    const index=equipment.findIndex(item=>item.id===input.equipment.id);
    equipment[index]={...equipment[index],...input.equipment,updatedAt:'2099-01-01T00:00:01.123456Z'};
    return route.fulfill({json:equipment[index]});
  });
  await page.route('**/api/platform/requests',async route=>{
    const {operation,input}=route.request().postDataJSON();
    if(operation==='save') {
      saveWrites++;
      requests[0]={...input.request,updatedAt:`2099-01-01T00:00:0${saveWrites}.123456Z`};
      const committed={...requests[0]};
      if(holdRequestSave){captureSave();await new Promise(resolve=>{releaseSave=resolve;});}
      return route.fulfill({json:committed});
    }
    if(operation==='setStatus') {
      statusWrites++;
      requests[0]={...requests[0],status:input.status,updatedAt:'2099-01-01T00:01:00.123456Z'};
      return route.fulfill({json:requests[0]});
    }
    if(operation==='delete'){
      deleteWrites++;
      if(input.expectedUpdatedAt!==requests[0].updatedAt) return route.fulfill({status:409,json:{error:{code:'stale_delete',message:'The request changed after you opened the confirmation.'}}});
      requests.length=0;
      return route.fulfill({json:null});
    }
    return route.fallback();
  });
  await page.setViewportSize({width:1440,height:1000});
  await page.evaluate(()=>localStorage.setItem('currentWorkspaceId','audit-workspace'));
  await page.goto(`${origin}/equipment?selected=audit-camera`);
  await page.getByRole('textbox',{name:'Equipment location',exact:true}).fill('Saved on full page');
  await page.getByRole('button',{name:'Open full page',exact:true}).click();
  const saveEquipment=prompt.getByRole('button',{name:'Save changes',exact:true});
  await prompt.waitFor();
  await page.waitForFunction(()=>Boolean(document.activeElement?.closest('[role="dialog"]')));
  await saveEquipment.focus();
  await page.keyboard.press('Enter');
  try {
    const savingEquipment=prompt.getByRole('button',{name:'Saving…',exact:true});
    await savingEquipment.waitFor();
    check(await savingEquipment.evaluate(button=>button===document.activeElement),'Equipment guard lost focus while saving');
    check(await savingEquipment.isDisabled() && await prompt.getByRole('button',{name:'Discard',exact:true}).isDisabled(),'Equipment guard allowed another action while saving');
    check(await prompt.getByRole('button',{name:'Cancel',exact:true}).isEnabled(),'Equipment guard disabled Cancel while saving');
    await page.keyboard.press('Enter');
    await page.keyboard.press('Space');
  } finally {
    releaseEquipmentSave();
  }
  await prompt.getByRole('alert').filter({hasText:'Retry this saved destination'}).waitFor();
  check(page.url().includes('?selected='),'Failed save navigated');
  check(await saveEquipment.evaluate(button=>button===document.activeElement),'Equipment guard lost focus after save failure');
  await page.keyboard.press('Enter');
  await page.waitForURL('**/equipment/audit-camera');
  check(equipmentSaveAttempts===2,'Equipment guard submitted more than one save per attempt');
  check((await page.getByRole('textbox',{name:'Equipment location',exact:true}).inputValue())==='Saved on full page','Saved destination lost edits');
  results.push({id:'Q044-Q252-save-retry-destination',pass:true});

  await page.goto(`${origin}/bookings?selected=audit-booking`);
  await page.getByRole('textbox',{name:'Booked by',exact:true}).fill('Booking responsive draft');
  await page.getByRole('button',{name:/^Second booking/}).click();
  await prompt.waitFor();
  await prompt.getByRole('button',{name:'Cancel',exact:true}).click();
  await prompt.waitFor({state:'hidden'});
  check((await page.getByRole('textbox',{name:'Booked by',exact:true}).inputValue())==='Booking responsive draft','Booking selection lost draft');
  await page.setViewportSize({width:390,height:844});
  await page.getByRole('dialog',{name:'Booking details',exact:true}).waitFor();
  check((await page.getByRole('textbox',{name:'Booked by',exact:true}).inputValue())==='Booking responsive draft','Booking resize lost draft');
  await page.keyboard.press('Escape');
  await prompt.waitFor();
  await prompt.getByRole('button',{name:'Discard',exact:true}).click();
  await page.waitForURL('**/bookings');
  await page.setViewportSize({width:1440,height:1000});
  await page.goto(`${origin}/bookings/audit-booking`);
  await page.getByRole('link',{name:'Sony FX3 cinema camera',exact:true}).click();
  await page.waitForURL('**/equipment/audit-camera');
  await page.getByRole('link',{name:'Back',exact:true}).click();
  await page.waitForURL('**/bookings/audit-booking');
  results.push({id:'Q043-Q095-booking-and-HCON16-return',pass:true});

  await page.goto(`${origin}/requests?selected=audit-request`);
  await page.getByRole('textbox',{name:'Requested by',exact:true}).fill('Request responsive draft');
  await page.setViewportSize({width:390,height:844});
  await page.getByRole('dialog',{name:'Request details',exact:true}).waitFor();
  check((await page.getByRole('textbox',{name:'Requested by',exact:true}).inputValue())==='Request responsive draft','Request resize lost draft');
  await page.keyboard.press('Escape');
  await prompt.waitFor();
  await prompt.getByRole('button',{name:'Cancel',exact:true}).click();
  await prompt.waitFor({state:'hidden'});
  await page.getByRole('button',{name:'Open full page',exact:true}).click();
  await prompt.getByRole('button',{name:'Save changes',exact:true}).click();
  await page.waitForURL('**/requests/audit-request');
  await page.getByRole('link',{name:'Back',exact:true}).waitFor();
  results.push({id:'Q095-request-and-save-destination',pass:true});

  await page.setViewportSize({width:1440,height:1000});
  await page.getByRole('textbox',{name:'Requested by',exact:true}).fill('Response held after commit');
  holdRequestSave=true;
  saveCaptured=new Promise(resolve=>{captureSave=resolve;});
  await page.getByRole('button',{name:'Save',exact:true}).click();
  await saveCaptured;
  check((await page.getByRole('button',{name:'More request actions',exact:true}).count())===0,'Competing lifecycle menu enabled while saving');
  check(statusWrites===0 && deleteWrites===0,'Lifecycle wrote during save');
  check(await page.getByRole('button',{name:'Discard',exact:true}).isDisabled(),'Discard enabled during save');
  await page.getByRole('button',{name:'Work',exact:true}).click();
  await prompt.waitFor();
  check(await prompt.getByRole('button',{name:'Discard',exact:true}).isDisabled(),'Guard discarded a pending save');
  await prompt.getByRole('button',{name:'Cancel',exact:true}).click();
  await prompt.waitFor({state:'hidden'});
  releaseSave();
  await page.getByRole('button',{name:'More request actions',exact:true}).waitFor();
  holdRequestSave=false;
  const requestStatus=page.getByRole('combobox',{name:'Request status',exact:true});
  const statusBeforeArchive=requests[0].status;
  const statusLabelBeforeArchive=(await requestStatus.innerText()).trim();
  await page.getByRole('button',{name:'More request actions',exact:true}).click();
  await page.getByRole('menuitem',{name:'Archive',exact:true}).click();
  await page.getByText('Request archived',{exact:true}).waitFor();
  check(requests[0].status==='archived','Archive not committed');
  check((await requestStatus.innerText()).includes('Archived'),'Save restored stale status');
  const undoToast=page.getByRole('region',{name:'Notifications',exact:true}).locator('[role="dialog"], [role="alertdialog"]').filter({hasText:'Request archived'});
  await undoToast.getByRole('button',{name:'Undo',exact:true}).click();
  await undoToast.waitFor({state:'detached'});
  await page.waitForFunction(expected => [...document.querySelectorAll('[role="combobox"]')].some(element => element.innerText.trim() === expected),statusLabelBeforeArchive);
  check(requests[0].status===statusBeforeArchive && statusWrites===2,'Undo did not restore the request to its pre-archive status exactly once');

  await page.getByRole('button',{name:'More request actions',exact:true}).click();
  await page.getByRole('menuitem',{name:'Archive',exact:true}).click();
  await page.getByText('Request archived',{exact:true}).waitFor();
  check(requests[0].status==='archived' && statusWrites===3,'The request could not be archived again after Undo');
  await page.getByRole('button',{name:'More request actions',exact:true}).click();
  await page.getByRole('menuitem',{name:'Delete',exact:true}).click();
  const deleteDialog=page.getByRole('alertdialog',{name:'Delete request?',exact:true});
  await deleteDialog.waitFor();
  const titleBeforeDelete=requests[0].title;
  requests[0]={...requests[0],title:'Renamed by another editor',updatedAt:'2099-01-01T00:01:00.123457Z'};
  await deleteDialog.getByRole('button',{name:'Delete request',exact:true}).click();
  await deleteDialog.getByRole('alert').filter({hasText:'The request changed'}).waitFor();
  check(requests.length===1 && deleteWrites===1,'Stale confirmation removed the changed request or retried');
  await deleteDialog.getByRole('button',{name:'Refresh details',exact:true}).click();
  await deleteDialog.waitFor({state:'hidden'});
  await page.getByText('Renamed by another editor',{exact:true}).first().waitFor();
  check(deleteWrites===1,'Refresh deleted the request without reconfirmation');
  await page.getByRole('button',{name:'More request actions',exact:true}).click();
  await page.getByRole('menuitem',{name:'Delete',exact:true}).click();
  await deleteDialog.getByRole('button',{name:'Delete request',exact:true}).click();
  await page.waitForURL('**/requests');
  check(requests.length===0,'Delete did not persist');
  // Its Archive Undo notification closes with the deletion; allow the exit animation, not the 8s Undo window.
  await page.getByText(titleBeforeDelete,{exact:true}).first().waitFor({state:'hidden',timeout:3000}).catch(()=>{});
  check((await page.getByText(titleBeforeDelete,{exact:true}).count())===0,'Deleted request restored');
  check((await page.getByText('Renamed by another editor',{exact:true}).count())===0,'Renamed request stayed in the list after deletion');
  check(deleteWrites===2,'The current version was not sent exactly once');
  results.push({id:'Q101-Q102-serialized-lifecycle',pass:true,statusWrites,deleteWrites});
  results.push({id:'Q193-stale-request-delete',pass:true});
  check(pageErrors.length===0,JSON.stringify(pageErrors));
  check(missing.size===0,JSON.stringify([...missing]));
  return {results,pageErrors,missing:[...missing]};
}
