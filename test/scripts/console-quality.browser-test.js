// Build console and start node test/scripts/serve-browser-preview.mjs, then:
// playwright-cli -s=console-quality open http://127.0.0.1:5188
// playwright-cli -s=console-quality run-code --filename test/scripts/console-quality.browser-test.js
// All API traffic is intercepted. Unexpected operations fail; no live writes occur.
async (page) => {
  const origin = new URL(page.url()).origin;
  if (!/^http:\/\/127\.0\.0\.1:\d+$/.test(origin)) throw new Error('Use an isolated loopback preview.');
  page.removeAllListeners('dialog');
  page.on('dialog', dialog => dialog.accept());
  const user = { id: 'audit-user', email: 'audit@example.test', name: 'Craig', surname: 'Reviewer', emailVerified: true, image: null };
  const role = { id: 'audit-admin', name: 'Admin', can_create: true, can_read: true, can_update: true, can_delete: true, can_manage_roles: true };
  const equipment = [{ id: 'audit-camera', name: 'Sony FX3 cinema camera', serialNumber: 'FX3-001', category: 'camera', status: 'available', location: 'Media cupboard', lastActiveDate: new Date().toISOString(), bookedBy: null, thumbnail: null, updatedAt: '2026-11-18T00:00:00.123456Z' }];
  const requests = [{ id: 'audit-request', title: 'Sunday service livestream', status: 'not_started', category: 'video', categoryName: 'Video', createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(), dueDate: new Date(Date.now() + 3600000).toISOString(), requestedBy: 'Worship team', who: 'Media volunteers', what: 'Stream the morning service', when: 'Sunday morning', where: 'Main auditorium', why: 'Remote congregation', how: 'Use production cameras', flow: '' }];
  const checklists = [{ id: 'audit-checklist', kind: 'instance', name: 'Sunday production checks', description: 'Prepare the room and production desk.', items: [], sections: [{ id: 'audit-section', name: 'Before service', items: [{ id: 'audit-check', label: 'Check camera batteries', checked: false }, { id: 'audit-audio', label: 'Check audio levels', checked: false }] }], createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() }];
  const bookings = [{ id: 'audit-booking', trackingCode: 'AUDIT123', title: 'Sunday camera kit', bookedBy: 'Media team', checkedOutDate: new Date().toISOString(), expectedReturnAt: new Date(Date.now() + 86400000).toISOString(), returnedDate: null, duration: '1 day', status: 'booked', items: [{ id: 'audit-booking-item', equipmentId: equipment[0].id, equipmentName: equipment[0].name, serialNumber: equipment[0].serialNumber, equipmentCategory: 'camera', equipmentThumbnail: null }], createdAt: new Date().toISOString(), updatedAt: '2026-11-18T00:00:00.123456Z' }];
  const missing = new Set();
  const pageErrors = [];
  page.removeAllListeners('pageerror');
  page.on('pageerror', error => pageErrors.push(error.message));
  let failEquipmentSave = false;
  const failingWrites = new Set();
  let failSession = false;
  let failRefresh = false;
  let holdNextEquipmentRefresh = false;
  let releaseEquipmentRefresh;
  let announceEquipmentRefresh;
  let requestSaveAttempts = 0;
  let conflictBookingSave = true;
  let bookingSaveAttempts = 0;
  let holdChecklistSave = false;
  let releaseChecklistSave;
  const checklistWrites = [];
  const empty = new Set(['requests.listArchived','requests.listAssignedIds', 'requests.listAssignees','venues.list','venues.listEvents','venueBookings.list','streams.list','streams.listZoomMeetings', 'streams.listProviderCreateAttempts','overview.scheduledMessages','users.all','users.requestAssignees','users.withRoles','users.invitations','users.memberTypes','broadcasts.list','telegram.listGroups','notification-settings.templates','notification-settings.telegramGroups']);
  await page.unroute('**/api/**');
  await page.route('**/api/**', async route => {
    const path = new URL(route.request().url()).pathname;
    if (path === '/api/auth/get-session' && failSession) return route.fulfill({ status: 502, json: { error: { code: 'unavailable', message: 'Temporarily unavailable' } } });
    if (path === '/api/auth/get-session') return route.fulfill({ json: { session: { id: 'audit-session', userId: user.id, expiresAt: '2099-01-01T00:00:00Z' }, user } });
    if (!path.startsWith('/api/platform/')) { missing.add(path); return route.fulfill({ status: 404, json: { error: { code: 'fixture_missing', message: path } } }); }
    const { operation, input } = route.request().postDataJSON();
    const key = `${path.split('/').pop()}.${operation}`;
    if (failingWrites.has(key)) return route.fulfill({status: 503, json: {error: {code:'unavailable',message:'Try saving these details again.'}}});
    let json;
    if (key === 'users.getProfile') json = { ...user, avatarUrl: null, telegramChatId: null, currentDuty: null, statusMessage: null };
    else if (key === 'users.getPreferences') json = { defaultCalendarView: 'week', overviewItemKinds: ['request','equipment','venue','stream','message'] };
    else if (key === 'workspaces.directory') json = { workspaces: [{ id: 'audit-workspace', name: 'Media team', slug: 'media-team', description: null }], memberships: [{ workspaceId: 'audit-workspace', userId: user.id, role }] };
    else if (key === 'dailyQuotes.getDaily') json = { quote: null, date: '2026-11-09', timezone: 'Africa/Johannesburg', overridden: false };
    else if (key === 'equipment.list') {
      if (holdNextEquipmentRefresh) {
        holdNextEquipmentRefresh = false;
        const heldRead = new Promise(resolve => { releaseEquipmentRefresh = resolve; });
        announceEquipmentRefresh?.();
        announceEquipmentRefresh = undefined;
        await heldRead;
      }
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
    else if (key === 'requests.list') json = requests;
    else if (key === 'requests.getById') json = requests.find(item => item.id === input.id) ?? null;
    else if (key === 'requests.save') {
      requestSaveAttempts += 1;
      if (requestSaveAttempts <= 2) {
        requests[0] = {
          ...requests[0],
          status: 'in_progress',
          what: 'New server description',
          requestedBy: requestSaveAttempts === 1 ? 'Saved requester' : 'Newer saved requester',
          updatedAt: requestSaveAttempts === 1 ? '2099-01-01T00:00:00.123456Z' : '2099-01-01T00:00:00.123457Z',
        };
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
  await page.setViewportSize({ width: 1440, height: 1000 });
  failSession = true;
  await page.goto(`${origin}/equipment`);
  await page.getByRole('heading', { name: "Couldn't check your sign-in status", exact: true }).waitFor();
  if (await page.getByRole('button', { name: 'Retry', exact: true }).count() !== 1) throw new Error('Initial load failure duplicates retry actions');
  await page.screenshot({ path: 'output/playwright/sign-in-recovery.png' });
  failSession = false;
  await page.getByRole('button', { name: 'Retry', exact: true }).click();
  await page.getByRole('heading', { name: 'Equipment', exact: true }).waitFor();
  await page.getByText(equipment[0].name, { exact: true }).first().waitFor();
  await page.screenshot({ path: 'output/playwright/equipment-desktop.png' });
  const equipmentOpener = page.getByRole('button', { name: /^Sony FX3 cinema camera/ });
  await equipmentOpener.focus();
  await equipmentOpener.press('Enter');
  const location = page.getByRole('textbox', { name: 'Equipment location', exact: true });
  await location.fill('Annex studio');
  failEquipmentSave = true;
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await page.getByText("Couldn't save equipment", { exact: true }).first().waitFor();
  if (await location.inputValue() !== 'Annex studio') throw new Error('Failed save discarded draft');
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await page.getByRole('alert').filter({hasText:"Couldn't save equipment"}).waitFor();
  await page.screenshot({ path: 'output/playwright/desktop-drawer-save-retry.png' });
  failSession = true;
  const focusRequest = page.waitForResponse(response => response.url().endsWith('/api/auth/get-session'));
  await page.evaluate(() => window.dispatchEvent(new Event('focus')));
  await focusRequest;
  if (await location.inputValue() !== 'Annex studio') throw new Error('Transient session failure discarded draft');
  await page.getByText("Couldn't check your sign-in status", { exact: true }).first().waitFor();
  failSession = false;
  await page.getByText('Retry', { exact: true }).first().click();
  await page.getByText("Couldn't check your sign-in status", { exact: true }).first().waitFor({ state: 'hidden' });
  failEquipmentSave = false;
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await page.getByText('Equipment saved', { exact: true }).first().waitFor();
  await page.getByRole('button', { name: 'Close equipment', exact: true }).click();
  await page.getByRole('region', { name: 'Equipment details', exact: true }).waitFor({ state: 'hidden' });
  if (!(await equipmentOpener.evaluate(element => element === document.activeElement))) throw new Error('Closing desktop details lost opener focus');
  failRefresh = true;
  holdNextEquipmentRefresh = true;
  let refreshStarted;
  const refreshGateStarted = new Promise(resolve => { refreshStarted = resolve; });
  announceEquipmentRefresh = refreshStarted;
  await page.evaluate(() => { const now = Date.now(); Date.now = () => now + 3_600_000; });
  await page.getByRole('button', { name: 'Work', exact: true }).click();
  await page.getByRole('button', { name: 'People & resources', exact: true }).click();
  await page.getByRole('link', { name: 'Equipment', exact: true }).click();
  await refreshGateStarted;
  await page.getByText(equipment[0].name, { exact: true }).first().waitFor();
  if (await page.getByText('No equipment yet', { exact: true }).count()) throw new Error('A stale Equipment refresh flashed its empty state while pending.');
  if (await page.getByText('Some information may be out of date', { exact: true }).count()) throw new Error('A stale Equipment refresh displayed its error before the held read completed.');
  releaseEquipmentRefresh?.();
  releaseEquipmentRefresh = undefined;
  await page.getByText('Some information may be out of date', { exact: true }).first().waitFor();
  await page.getByText(equipment[0].name, { exact: true }).first().waitFor();
  await page.screenshot({ path: 'output/playwright/refresh-recovery.png' });
  failRefresh = false;
  await page.getByText('Retry', { exact: true }).first().click();
  await page.getByText('Some information may be out of date', { exact: true }).first().waitFor({ state: 'hidden' });
  await page.goto(`${origin}/checklists/audit-checklist`);
  await page.getByRole('button', { name: 'Toggle section Before service', exact: true }).waitFor();
  const toggle = page.getByRole('button', { name: 'Toggle section Before service', exact: true });
  await toggle.click();
  if (await toggle.getAttribute('aria-expanded') !== 'false') throw new Error('Section did not collapse');
  await page.getByRole('button', { name: 'Section actions for Before service', exact: true }).click();
  await page.getByRole('menuitem', { name: 'Rename section', exact: true }).click();
  const sectionName = page.getByRole('textbox', { name: 'Checklist section name', exact: true });
  await sectionName.fill('Camera preparation');
  await sectionName.press('Enter');
  const renamedToggle = page.getByRole('button', { name: 'Toggle section Camera preparation', exact: true });
  await renamedToggle.waitFor();
  if (await renamedToggle.getAttribute('aria-expanded') !== 'false') throw new Error('Rename toggled section');
  await renamedToggle.click();
  holdChecklistSave = true;
  checklistWrites.length = 0;
  await page.getByRole('checkbox', { name: 'Mark Check camera batteries complete', exact: true }).click();
  await page.getByRole('checkbox', { name: 'Mark Check audio levels complete', exact: true }).click();
  await page.getByRole('checkbox', { name: 'Mark Check camera batteries incomplete', exact: true }).waitFor();
  if (checklistWrites.length !== 1) throw new Error('Checklist writes ran concurrently');
  const bothSaved = page.waitForResponse(response => {
    if (!response.url().endsWith('/api/platform/checklists')) return false;
    const command = response.request().postDataJSON();
    return command.operation === 'save' && command.input.checklist.sections[0].items.every(item => item.checked);
  });
  releaseChecklistSave();
  await bothSaved;
  await page.reload();
  await page.getByRole('checkbox', { name: 'Mark Check camera batteries incomplete', exact: true }).waitFor();
  await page.getByRole('checkbox', { name: 'Mark Check audio levels incomplete', exact: true }).waitFor();
  await page.screenshot({ path: 'output/playwright/checklist-desktop.png' });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`${origin}/equipment`);
  await page.getByRole('heading', { name: 'Equipment', exact: true }).waitFor();
  await page.getByText(equipment[0].name, { exact: true }).first().waitFor();
  await page.screenshot({ path: 'output/playwright/equipment-phone.png' });
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
  if (overflow) throw new Error('Phone layout overflows horizontally');
  await page.getByRole('link', { name: /^Sony FX3 cinema camera/ }).click();
  await page.getByRole('heading', { name: equipment[0].name, exact: true }).waitFor();
  await page.screenshot({ path: 'output/playwright/equipment-detail-phone.png' });
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto(`${origin}/equipment`);
  await page.getByRole('button', { name: /^Sony FX3 cinema camera/ }).click();
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole('dialog', { name: 'Equipment details', exact: true }).waitFor();
  await page.keyboard.press('Escape');
  await page.getByRole('dialog', { name: 'Equipment details', exact: true }).waitFor({ state: 'hidden' });
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto(`${origin}/account/settings`);
  await page.getByRole('combobox', { name: 'Default work view', exact: true }).waitFor();
  await page.screenshot({ path: 'output/playwright/settings-desktop.png' });
  await page.goto(`${origin}/requests/audit-request`);
  const requestedBy = page.getByRole('textbox', { name: 'Requested by', exact: true });
  await requestedBy.fill('Local request edit');
  await page.getByRole('combobox', { name: 'Request status', exact: true }).click();
  await page.getByRole('option', { name: 'Completed', exact: true }).click();
  const requestSave = page.getByRole('button', { name: 'Save', exact: true });
  const comparison = page.getByRole('region', { name: 'Resolve conflicting edits', exact: true });
  const keepRequester = comparison.getByRole('button', { name: 'Keep mine for Requested by' });
  const keepStatus = comparison.getByRole('button', { name: 'Keep mine for Status' });
  const latestStatus = comparison.getByRole('button', { name: 'Use latest for Status' });
  async function verifyRequestFocus(target) {
    await page.waitForFunction(element => document.activeElement === element, await target.elementHandle());
  }
  await requestSave.click();
  await comparison.getByText('Saved requester', { exact: true }).waitFor();
  await comparison.getByText('Local request edit', { exact: true }).waitFor();
  await comparison.getByText('In progress', { exact: true }).waitFor();
  if (await page.getByText('Some fields changed while you were editing', { exact: true }).count() !== 1
    || await page.getByText(/Latest details are loaded and your changes are kept/).count()) {
    throw new Error('An overlapping change displayed duplicate recovery notices');
  }
  if (await requestedBy.inputValue() !== 'Local request edit' || !await requestSave.isDisabled() || requestSaveAttempts !== 1) {
    throw new Error('Conflict recovery discarded the local edit or allowed a blind retry');
  }
  await comparison.scrollIntoViewIfNeeded();
  await page.screenshot({ path: 'output/playwright/request-conflict-recovery.png' });
  await keepRequester.press('Enter');
  await verifyRequestFocus(keepStatus);
  if (!await requestSave.isDisabled()) throw new Error('A remaining field conflict did not block Save');
  await latestStatus.press('Enter');
  await verifyRequestFocus(requestSave);
  await requestSave.click();
  await comparison.getByText('Newer saved requester', { exact: true }).waitFor();
  if (!await requestSave.isDisabled() || requestSaveAttempts !== 2) throw new Error('An earlier choice was applied to an unseen version');
  await keepRequester.click();
  await requestSave.click();
  await page.getByText('Request saved', { exact: true }).first().waitFor();
  if (requestSaveAttempts !== 3 || requests[0].requestedBy !== 'Local request edit') throw new Error('Conflict retry did not persist the explicitly chosen edit');
  await page.clock.install();
  await page.goto(`${origin}/requests`);
  await page.getByText('Sunday service livestream', { exact: true }).waitFor();
  requests.push({ ...requests[0], id: 'audit-public-intake', title: 'Request from the public site' });
  await page.clock.fastForward(31_000);
  await page.getByText('Request from the public site', { exact: true }).waitFor({ timeout: 5_000 });
  await page.screenshot({ path: 'output/playwright/requests-desktop.png' });
  await page.goto(`${origin}/bookings/audit-booking`);
  await page.getByRole('heading', { name: 'Sunday camera kit', exact: true }).waitFor();
  await page.screenshot({ path: 'output/playwright/booking-desktop.png' });
  await page.evaluate(() => {
    if (navigator.mediaDevices) navigator.mediaDevices.getUserMedia = async () => { throw new DOMException('No camera attached', 'NotFoundError'); };
  });
  await page.getByRole('button', { name: 'More booking actions', exact: true }).click();
  const bookingActions = page.getByRole('menu');
  await bookingActions.getByRole('menuitem', { name: 'Delete booking', exact: true }).waitFor();
  await bookingActions.getByRole('menuitem', { name: 'Scan booking items', exact: true }).click();
  const scanner = page.getByRole('dialog', { name: 'Scan booking items', exact: true });
  await scanner.getByRole('textbox', { name: 'Equipment code', exact: true }).fill('FX3-001');
  await scanner.getByRole('textbox', { name: 'Equipment code', exact: true }).press('Enter');
  await scanner.getByText('1 of 1 scanned', { exact: true }).waitFor();
  await scanner.getByRole('button', { name: 'Check out', exact: true }).and(page.locator('button:enabled')).waitFor();
  await scanner.getByRole('button', { name: 'Close', exact: true }).filter({ hasText: 'Close' }).click();
  await scanner.waitFor({ state: 'hidden' });
  await page.getByRole('button', { name: 'More booking actions', exact: true }).click();
  await page.getByRole('menuitem', { name: 'All items scanned', exact: true }).waitFor();
  const bookedBy = page.getByRole('textbox', { name: 'Booked by', exact: true });
  await bookedBy.fill('Local booking edit');
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await page.getByText(/This booking changed elsewhere. Latest details are loaded/).first().waitFor();
  if (await bookedBy.inputValue() !== 'Local booking edit') throw new Error('Booking conflict discarded the local edit');
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await page.getByText('Booking saved', { exact: true }).first().waitFor();
  if (bookingSaveAttempts !== 2 || bookings[0].bookedBy !== 'Local booking edit') throw new Error('Booking conflict retry did not persist the retained edit');
  await page.screenshot({ path: 'output/playwright/booking-conflict-recovery.png' });
  const touch = await page.context().newCDPSession(page);
  await touch.send('Emulation.setTouchEmulationEnabled',{enabled:true,maxTouchPoints:1});
  async function activateSave(phone) {
    const button = page.getByRole('button',{name:'Save',exact:true}).and(page.locator('button:enabled'));
    await button.waitFor();
    if (!phone) { await button.click(); return; }
    await button.scrollIntoViewIfNeeded();
    const bounds = await button.boundingBox();
    if (!bounds) throw new Error('The Save action has no touch target');
    await touch.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:bounds.x+bounds.width/2,y:bounds.y+bounds.height/2}]});
    await touch.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
  }
  async function exerciseEditorRetry(editor, phone) {
    await page.setViewportSize(phone ? {width:390,height:844} : {width:1440,height:1000});
    await page.goto(origin + (phone ? editor.detailPath : editor.listPath));
    if (!phone) await page.getByRole('button',{name:editor.itemPattern}).first().click();
    const field = page.getByRole('textbox',{name:editor.field,exact:true});
    await field.fill(phone ? 'Phone retry value' : 'Drawer retry value');
    failingWrites.add(editor.operation);
    function isFailedSave(response) {
      const [capability,operation] = editor.operation.split('.');
      return response.status() === 503 && response.url().endsWith('/api/platform/' + capability) && response.request().postDataJSON().operation === operation;
    }
    let failedResponse = page.waitForResponse(isFailedSave);
    await activateSave(phone);
    await failedResponse;
    const alert = page.getByRole('alert').filter({hasText:editor.errorTitle});
    await alert.waitFor();
    if (await page.getByRole('region',{name:'Notifications'}).getByText(editor.errorTitle,{exact:true}).count()) throw new Error('Save error escaped into an overlay');
    failedResponse = page.waitForResponse(isFailedSave);
    await activateSave(phone);
    await failedResponse;
    await alert.waitFor();
    if (await field.inputValue() !== (phone ? 'Phone retry value' : 'Drawer retry value')) throw new Error('Save failure lost local fields');
    await page.screenshot({path:'output/playwright/' + editor.name + (phone ? '-phone' : '-drawer') + '-inline-retry.png'});
    failingWrites.delete(editor.operation);
    await activateSave(phone);
    await page.getByText(editor.savedTitle,{exact:true}).first().waitFor();
    await alert.waitFor({state:'hidden'});
  }
  const retryEditors = [
    {name:'equipment',listPath:'/equipment',detailPath:'/equipment/audit-camera',itemPattern:/^Sony FX3 cinema camera/,field:'Equipment location',operation:'equipment.update',errorTitle:"Couldn't save equipment",savedTitle:'Equipment saved'},
    {name:'request',listPath:'/requests',detailPath:'/requests/audit-request',itemPattern:/^Sunday service livestream/,field:'Requested by',operation:'requests.save',errorTitle:"Couldn't save request",savedTitle:'Request saved'},
    {name:'booking',listPath:'/bookings',detailPath:'/bookings/audit-booking',itemPattern:/^Sunday camera kit/,field:'Booked by',operation:'bookings.update',errorTitle:"Couldn't save booking",savedTitle:'Booking saved'},
  ];
  for (const editor of retryEditors) {
    await exerciseEditorRetry(editor,false);
    await exerciseEditorRetry(editor,true);
  }
  await page.setViewportSize({width:1440,height:1000});
  await page.goto(origin + '/bookings');
  await page.getByRole('button',{name:/^Sunday camera kit/}).first().click();
  const expectedReturnDate = page.getByLabel('Expected return date',{exact:true});
  const laterReturnDate = new Date(`${await expectedReturnDate.inputValue()}T00:00:00Z`);
  laterReturnDate.setUTCDate(laterReturnDate.getUTCDate() + 1);
  await expectedReturnDate.fill('2026-11-17');
  await page.getByRole('button',{name:'Close booking',exact:true}).click();
  const unsaved = page.getByRole('dialog').filter({hasText:'Unsaved changes'});
  await unsaved.getByRole('button',{name:'Save changes',exact:true}).click();
  await unsaved.getByRole('alert').getByText('Expected return must be after checkout.',{exact:true}).waitFor();
  await unsaved.getByRole('button',{name:'Save changes',exact:true}).click();
  await unsaved.evaluate(element => Promise.all(element.getAnimations({subtree:true}).map(animation => animation.finished.catch(() => undefined))));
  await page.screenshot({path:'output/playwright/booking-validation-guard-inline.png'});
  await unsaved.getByRole('button',{name:'Cancel',exact:true}).click();
  await expectedReturnDate.fill(laterReturnDate.toISOString().slice(0, 10));
  await page.getByRole('button',{name:'Close booking',exact:true}).click();
  await unsaved.getByRole('button',{name:'Save changes',exact:true}).click();
  await unsaved.waitFor({state:'hidden'});
  await touch.detach();
  await page.goto(`${origin}/equipment/audit-camera`);
  await page.getByRole('button', { name: 'Print', exact: true }).waitFor();
  await page.route('https://images.example.test/thumbnail.png', route => route.fulfill({ contentType: 'image/png', headers: { 'Access-Control-Allow-Origin': '*' }, body: 'image fixture' }));
  const imageStatus = await page.evaluate(() => fetch('https://images.example.test/thumbnail.png', { credentials: 'omit', referrerPolicy: 'no-referrer' }).then(response => response.status));
  if (imageStatus !== 200) throw new Error('HTTPS thumbnail request blocked by deployment CSP');
  // Replace only the native print dialog; the app's load/print listeners still run under CSP.
  await page.evaluate(() => {
    const open = window.open;
    window.open = function (...args) {
      const popup = open.apply(window, args);
      if (popup) popup.print = () => { popup.document.body.dataset.printInvoked = 'true'; };
      return popup;
    };
  });
  const popupEvent = page.waitForEvent('popup');
  await page.getByRole('button', { name: 'Print', exact: true }).click();
  const popup = await popupEvent;
  await popup.locator('body[data-print-invoked="true"]').waitFor();
  if (await popup.locator('script').count()) throw new Error('QR label includes an inline script');
  await popup.getByRole('heading', { name: equipment[0].name, exact: true }).waitFor();
  await popup.screenshot({ path: 'output/playwright/qr-print.png' });
  const closed = popup.waitForEvent('close');
  await popup.evaluate(() => window.dispatchEvent(new Event('afterprint')));
  await closed;
  requests[0].title = 'Sunday morning service livestream production and camera crew coordination';
  bookings[0] = { ...bookings[0], requestId: requests[0].id, requestedEquipment: ['X'.repeat(120)], otherEquipment: 'https://example.test/' + 'x'.repeat(950) };
  await page.setViewportSize({ width: 320, height: 844 });
  await page.goto(`${origin}/bookings/audit-booking`);
  const equipmentRequest = page.getByText(bookings[0].otherEquipment, { exact: true });
  await equipmentRequest.waitFor();
  if (await equipmentRequest.evaluate(element => element.scrollWidth > element.clientWidth)) {
    throw new Error('Requested equipment text overflows its phone column');
  }
  const requestedLabel = page.getByText(bookings[0].requestedEquipment[0], { exact: true });
  if (await requestedLabel.evaluate(element => element.parentElement.getBoundingClientRect().width > innerWidth)) {
    throw new Error('Requested equipment badge exceeds the phone width');
  }
  const bookingRequest = page.getByRole('link', { name: new RegExp(`^${requests[0].title}`) });
  await bookingRequest.waitFor();
  const linkFits = await bookingRequest.evaluate(element => {
    const link = element.getBoundingClientRect();
    const label = element.querySelector('.label-sm').getBoundingClientRect();
    const property = element.closest('[data-ui-property-value]').getBoundingClientRect();
    return label.top >= link.top && label.bottom <= link.bottom && link.top >= property.top && link.bottom <= property.bottom;
  });
  if (!linkFits) throw new Error('The linked request title overlaps neighboring properties');
  await equipmentRequest.scrollIntoViewIfNeeded();
  await page.screenshot({ path: 'output/playwright/booking-long-content-phone.png' });
  const staleLink = `${origin}/retired-workspace-page`;
  await page.goto(staleLink);
  await page.getByRole('heading', { name: 'Page not found', level: 1, exact: true }).waitFor();
  if (page.url() !== staleLink) throw new Error('The Console replaced the broken link before explaining it');
  await page.getByRole('link', { name: 'Go to Overview', exact: true }).click();
  await page.waitForURL(`${origin}/overview`);
  await page.getByText('Coming up', { exact: true }).waitFor();
  if (pageErrors.length) throw new Error(`Browser exceptions: ${pageErrors.join('; ')}`);
  if (missing.size) throw new Error(`Missing fixtures: ${[...missing].join(', ')}`);
  return { passed: ['initial session failure/retry', 'equipment save failure/retry', 'session failure preserves draft', 'background refresh retry retains data', 'checklist rename/collapse and ordered rapid completions', '390px reflow and named detail Escape', 'settings and populated requests/booking', 'booking scan and delete access through More booking actions', 'request overlap compares both values and requires a fresh choice after another edit', 'public request appears in an open Console list', 'camera-unavailable manual printed serial', 'QR print under production CSP', 'desktop and phone Request/Equipment/Booking mouse and touch retries without dismissing errors', 'booking validation and guard-modal retry', 'unknown Console link explains recovery'], missing: [...missing] };
}
