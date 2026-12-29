// Exercise Console collection recovery and filtering in an isolated preview.
async (previousPage) => {
  const origin = new URL(previousPage.url()).origin;
  if (!/^http:\/\/127\.0\.0\.1:\d+$/.test(origin)) throw new Error('Use an isolated loopback preview.');
  const page = await previousPage.context().newPage();
  const refreshNotice = 'Some information may be out of date';
  const now = new Date('2026-11-19T10:00:00Z');
  const createdAt = '2026-11-01T12:00:00Z';
  const checkedOutDate = '2026-11-20T12:00:00Z';
  const expectedReturnAt = '2026-11-20T13:00:00Z';
  const workspaceId = 'collection-workspace';
  const user = { id: 'collection-user', email: 'collections@example.test', name: 'Collection', surname: 'Reviewer', emailVerified: true, image: null, avatarUrl: null, currentDuty: null, statusMessage: null, telegramChatId: '123456789' };
  const role = { id: 'collection-manager', name: 'Manager', can_create: false, can_read: true, can_update: false, can_delete: false, can_manage_roles: true };
  const equipment = { id: 'collection-camera', name: 'Studio cinema camera', serialNumber: 'CAM-123', location: 'Studio', category: 'camera', status: 'available', lastActiveDate: createdAt, updatedAt: createdAt, bookedBy: null, thumbnail: null };
  const booking = { id: 'collection-booking', title: 'Booked studio equipment', trackingCode: 'KIT123', bookedBy: 'Studio team', checkedOutDate, expectedReturnAt, returnedDate: null, duration: '1 hour', status: 'booked', items: [], createdAt, updatedAt: createdAt };
  const request = { id: 'collection-request', title: 'Open studio request', status: 'not_started', category: 'video', categoryName: 'Video', createdAt, updatedAt: createdAt, dueDate: checkedOutDate, requestedBy: 'Studio team', who: 'Media', what: 'Studio audit', when: '', where: '', why: '', how: '', flow: '' };
  const archivedRequest = { ...request, id: 'collection-archived', title: 'Archived studio request', status: 'archived', dueDate: '2026-11-21T12:00:00Z' };
  const venue = { id: 'collection-venue', workspaceId, title: 'Studio venue series', venueId: 'studio', venueName: 'Studio', venueDescription: null, eventId: null, eventName: null, eventOther: null, trackingCode: 'VEN123', requestedBy: 'Studio team', status: 'auto', startsAt: '2026-11-17T12:00:00Z', endsAt: expectedReturnAt, recurrence: null, occurrences: [{ index: 0, startsAt: '2026-11-17T12:00:00Z', endsAt: '2026-11-17T13:00:00Z', slots: [] }, { index: 1, startsAt: checkedOutDate, endsAt: expectedReturnAt, slots: [] }], cancelledAt: null, cancelledBy: null, cancelReason: null, approvedAt: null, approvedBy: null, rejectedAt: null, rejectedBy: null, createdAt, updatedAt: createdAt };
  const maintenance = { ...equipment, id: 'collection-maintenance', name: 'Studio tripod', category: 'support', status: 'maintenance' };
  const completed = { ...request, id: 'collection-completed', title: 'Completed studio request', status: 'completed' };
  const returned = { ...booking, id: 'collection-returned', title: 'Returned studio equipment', status: 'returned', returnedDate: expectedReturnAt };
  const rejected = { ...venue, id: 'collection-rejected', title: 'Rejected studio booking', status: 'rejected', rejectedAt: createdAt };
  const broadcast = { id: 'collection-broadcast', workspaceId, createdBy: user.id, title: 'Studio broadcast', description: '', slug: 'studio-broadcast', kind: 'audio', createdAt, updatedAt: createdAt, items: [] };
  const group = { chatId: '-1001234567', title: 'Studio Telegram group', type: 'supergroup', isForum: false, active: false, workspaceId, addedAt: createdAt, removedAt: null, topics: [] };
  const seed = {
    'equipment.list': [equipment], 'bookings.list': [booking], 'requests.list': [request],
    'requests.listArchived': [archivedRequest], 'venueBookings.list': [venue], 'broadcasts.list': [broadcast],
    'users.withRoles': [{ ...user, role, memberTypeId: null }], 'notification-settings.telegramGroups': [group],
  };
  const emptyOperations = new Set(['checklists.list', 'overview.scheduledMessages', 'requests.listAssignedIds', 'requests.listAssignees', 'streams.list', 'streams.listZoomMeetings', 'streams.listProviderCreateAttempts', 'telegram.listGroups', 'users.all', 'users.invitations', 'users.memberTypes', 'users.requestAssignees', 'venues.list', 'venues.listEvents', 'notification-settings.templates']);
  const missing = new Set();
  const pageErrors = [];
  const results = [];
  const failedOperations = new Set();
  const emptyCollections = new Set();
  const reads = new Map();
  let archiveResponse;
  let includeDetailFixtures = false;
  const detailFixtures = { equipment: maintenance, bookings: returned, requests: completed, venueBookings: rejected };
  function recordError(error) { pageErrors.push(error.message); }
  page.on('pageerror', recordError);
  await page.route('**/api/**', async route => {
    const request = route.request();
    const path = new URL(request.url()).pathname;
    if (path === '/api/auth/get-session') return route.fulfill({ json: { session: { id: 'collection-session', userId: user.id, expiresAt: '2099-01-01T00:00:00Z' }, user } });
    if (!path.startsWith('/api/platform/')) { missing.add(path); return route.fulfill({ status: 404, json: { error: { code: 'fixture_missing', message: path } } }); }
    const { operation, input } = request.postDataJSON();
    const resource = path.split('/').pop();
    const key = `${resource}.${operation}`;
    reads.set(key, (reads.get(key) ?? 0) + 1);
    if (key === 'requests.listArchived' && archiveResponse) await archiveResponse;
    if (failedOperations.has(key)) return route.fulfill({ status: 503, json: { error: { code: 'unavailable', message: 'Studio records are temporarily unavailable.' } } });
    let json;
    if (key === 'users.getProfile') json = user;
    else if (key === 'users.getPreferences') json = { defaultCalendarView: 'week', overviewItemKinds: ['request'] };
    else if (key === 'users.availableRoles') json = [role];
    else if (key === 'workspaces.directory') json = { workspaces: [{ id: workspaceId, name: 'Collection checks', slug: 'collection-checks', description: null }], memberships: [{ workspaceId, userId: user.id, role }] };
    else if (key === 'dailyQuotes.getDaily') json = { quote: null, date: '2026-11-19', timezone: 'UTC', overridden: false };
    else if (key === 'requests.listCategories') json = [{ id: 'video', key: 'video', name: 'Video', active: true }];
    else if (key === 'notification-settings.get') json = { workspaceId, timezone: 'UTC', dateFormat: 'day-month-year-time', autoArchiveCompletedRequestsDays: 7, autoArchiveReturnedBookingsDays: 7 };
    else if (key === 'discussion.listComments' || key === 'discussion.listActivity') json = { items: [], nextCursor: null };
    else if (key === 'streams.getYouTubeConnection' || key === 'streams.getZoomConnection') json = null;
    else if (key === 'users.checklistAssignees') json = { members: [], items: {} };
    else if (emptyCollections.has(key) || emptyOperations.has(key)) json = [];
    else if (includeDetailFixtures && operation === 'getById' && resource in detailFixtures) {
      json = [...seed[`${resource}.list`], detailFixtures[resource]].find(item => item.id === input.id) ?? null;
    }
    else if (includeDetailFixtures && operation === 'list' && resource in detailFixtures) json = [...seed[key], detailFixtures[resource]];
    else if (key in seed) json = seed[key];
    else { missing.add(key); return route.fulfill({ status: 500, json: { error: { code: 'fixture_missing', message: key } } }); }
    return route.fulfill({ json });
  });

  function heading(name) { return page.getByRole('heading', { name, exact: true }); }
  function button(name) { return page.getByRole('button', { name, exact: true }); }
  function record(title) { return page.getByText(title, { exact: true }); }
  function notice(title) { return page.getByRole('region', { name: 'Notifications' }).getByText(title, { exact: true }); }
  function navigate(path) { return page.goto(origin + path, { waitUntil: 'commit' }); }
  const retry = page.locator('button:visible').filter({ hasText: /^Retry$/ });
  async function capture(name) {
    await page.screenshot({ path: `output/playwright/collection-${name}.png`, animations: 'disabled' });
  }
  async function changeFilters(trigger, statuses, range = null) {
    await button(trigger).click();
    const drawer = page.getByRole('dialog');
    await drawer.waitFor();
    for (const status of statuses) {
      const checkbox = drawer.getByRole('checkbox', { name: status, exact: true });
      const toggled = await checkbox.getAttribute('aria-checked') === 'true' ? 'false' : 'true';
      await checkbox.click();
      // The checkbox is controlled by the URL filter; wait for the commit so the next toggle starts from it.
      await checkbox.and(page.locator(`[aria-checked=${toggled}]`)).waitFor();
    }
    if (range) {
      const dates = drawer.getByRole('group', { name: range.label, exact: true });
      await dates.getByLabel('From', { exact: true }).fill(range.start);
      await dates.getByLabel('To', { exact: true }).fill(range.end);
    }
    await closeOptions();
  }
  // Phones end the sheet with Done; the desktop menu closes with Escape.
  async function closeOptions() {
    const drawer = page.getByRole('dialog', { name: 'Options', exact: true });
    if (page.viewportSize().width < 768) await drawer.getByRole('button', { name: 'Done', exact: true }).click();
    else await page.keyboard.press('Escape');
    await drawer.waitFor({ state: 'hidden' });
  }
  async function chooseOption(trigger, name) {
    await button(trigger).click();
    await page.getByRole('dialog', { name: 'Options', exact: true }).getByRole('button', { name, exact: true }).click();
    await closeOptions();
  }
  async function resetFilters() { await button('Reset filters').click(); }
  async function retryOnce(test) {
    await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
    if (await retry.count() !== 1) {
      await capture(`failure-${test.key.replaceAll('.', '-')}-${page.viewportSize().width}`);
      throw new Error(`${test.key}: expected one Retry action, found ${await retry.count()}`);
    }
    const beforeRetry = reads.get(test.key);
    failedOperations.delete(test.key);
    await retry.click();
    await record(test.row).waitFor();
    await notice(refreshNotice).waitFor({ state: 'hidden' });
    await retry.waitFor({ state: 'hidden' });
    if (reads.get(test.key) !== beforeRetry + 1) throw new Error(`${test.key}: Retry did not issue one read`);
  }
  async function verifyRecovery(test, width) {
    failedOperations.add(test.key);
    await navigate(test.path);
    await heading(test.initial).waitFor();
    await heading(test.initial).scrollIntoViewIfNeeded();
    await capture(`initial-${test.key.replaceAll('.', '-')}-${width}`);
    await retryOnce(test);
    failedOperations.add(test.key);
    await page.clock.fastForward(61_000);
    await page.evaluate(() => {
      for (const visibilityState of ['hidden', 'visible']) {
        Object.defineProperty(document, 'visibilityState', { configurable: true, value: visibilityState });
        document.dispatchEvent(new Event('visibilitychange', { bubbles: true }));
      }
      delete document.visibilityState;
    });
    await notice(refreshNotice).waitFor();
    await record(test.row).waitFor();
    await heading(test.initial).waitFor({ state: 'hidden' });
    if (test.search) {
      const search = page.getByRole('textbox', { name: 'Search broadcasts', exact: true });
      await search.fill('No such broadcast');
      await heading('No broadcasts match your search').waitFor();
      if (await retry.count() !== 1) throw new Error('Filtering cached records duplicated recovery.');
      await heading(test.initial).waitFor({ state: 'hidden' });
      await search.clear();
      await record(test.row).waitFor();
    }
    await capture(`cached-${test.key.replaceAll('.', '-')}-${width}`);
    await retryOnce(test);
    results.push(`${width}px ${test.key}: one initial Retry, one refresh Retry, cached records retained`);
  }
  async function verifyEmptyList(test) {
    await navigate(test.path);
    await record(test.row).waitFor();
    await changeFilters(test.trigger, test.statuses);
    await heading(test.filtered).waitFor();
    await heading(test.empty).waitFor({ state: 'hidden' });
    await record(test.row).waitFor({ state: 'hidden' });
    await capture(test.image);
    await resetFilters();
    await record(test.row).waitFor();
    emptyCollections.add(test.key);
    await page.reload({ waitUntil: 'commit' });
    await heading(test.empty).waitFor();
    await button('Reset filters').waitFor({ state: 'hidden' });
    emptyCollections.delete(test.key);
    results.push(`390px ${test.key}: status-only empty, Reset restores records, empty workspace copy`);
  }

  const cdp = await page.context().newCDPSession(page);
  async function tap(control) {
    await control.scrollIntoViewIfNeeded();
    const bounds = await control.boundingBox();
    if (!bounds) throw new Error('Missing touch target');
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: bounds.x + bounds.width / 2, y: bounds.y + bounds.height / 2 }] });
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  }
  async function expectFocus(control) {
    const handle = await control.elementHandle();
    try {
      await page.waitForFunction(element => document.activeElement === element, handle, { timeout: 4_000 });
    } catch {
      const focused = await page.evaluate(() => document.activeElement?.cloneNode().outerHTML);
      throw new Error(`Expected focus on ${control} at ${page.url()}, found ${focused}`);
    } finally {
      await handle.dispose();
    }
  }
  async function verifyDetailReturn(test, width) {
    const mobile = width < 768;
    await navigate(test.path);
    await record(test.unfiltered).waitFor();
    await changeFilters(test.trigger, test.statuses);
    const opener = page.getByRole(mobile ? 'link' : 'button', { name: new RegExp(`^${test.title}`) });
    await opener.waitFor();
    await record(test.unfiltered).waitFor({ state: 'hidden' });
    const source = page.url();
    async function assertReturned() {
      await page.waitForURL(source);
      await expectFocus(opener);
      await record(test.unfiltered).waitFor({ state: 'hidden' });
    }
    async function enterWithKeyboard() {
      await opener.focus();
      await page.keyboard.press('Enter');
    }
    if (mobile) {
      await tap(opener);
      const back = page.getByRole('link', { name: /^Back/ });
      await back.waitFor();
      const main = page.locator('#main-content');
      await expectFocus(main);
      await tap(back);
      await assertReturned();

      await enterWithKeyboard();
      await back.waitFor();
      await expectFocus(main);
      await page.keyboard.press('Tab');
      if (await main.evaluate(element => document.activeElement?.parentElement === element && document.activeElement.getAttribute('role') === 'presentation')) {
        await page.keyboard.press('Tab');
      }
      await expectFocus(back);
      await page.keyboard.press('Enter');
      await assertReturned();

      await enterWithKeyboard();
      await back.waitFor();
      await page.goBack();
      await assertReturned();
      await capture(`return-${test.path.slice(1)}-${width}`);
      await button(test.trigger).click();
      for (const name of test.statuses) {
        const checked = (test.checked ?? [test.statuses.at(-1)]).includes(name);
        const control = page.getByRole('dialog').getByRole('checkbox', { name, exact: true });
        await control.and(page.locator(`[aria-checked="${checked}"]`)).waitFor();
      }
      await closeOptions();
    } else {
      const panel = page.getByRole('region', { name: test.panel, exact: true });
      await enterWithKeyboard();
      await expectFocus(panel);
      await page.keyboard.press('Tab');
      await page.keyboard.press('Enter');
      await assertReturned();
      await enterWithKeyboard();
      await expectFocus(panel);
      await page.goBack();
      await assertReturned();
    }
    results.push(`${width}px ${test.path}: filter and opener focus survive detail and browser Back`);
  }

  try {
    await cdp.send('Emulation.setTimezoneOverride', { timezoneId: 'UTC' });
    await page.clock.install({ time: now });
    for (const width of [390, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      await verifyRecovery({ key: 'broadcasts.list', path: '/broadcasts', initial: "Couldn't load broadcasts", row: broadcast.title, search: true }, width);
      await verifyRecovery({ key: 'users.withRoles', path: '/telegram', initial: "Couldn't load members", row: `${user.name} ${user.surname}` }, width);
      await verifyRecovery({ key: 'notification-settings.telegramGroups', path: '/telegram', initial: "Couldn't load Telegram groups", row: group.title }, width);
    }

    await page.setViewportSize({ width: 390, height: 844 });
    await verifyEmptyList({ key: 'equipment.list', path: '/equipment?view=list', trigger: 'Equipment options', statuses: ['Available', 'Booked', 'Maintenance'], row: equipment.name, filtered: 'No equipment matches your filters', empty: 'No equipment yet', image: 'equipment-filtered-390' });
    await verifyEmptyList({ key: 'bookings.list', path: '/bookings?view=list', trigger: 'Booking options', statuses: ['Booked', 'Checked out', 'Returned'], row: booking.title, filtered: 'No bookings match your filters', empty: 'No bookings yet', image: 'bookings-filtered-390' });

    await page.setViewportSize({ width: 1440, height: 900 });
    await navigate('/bookings?view=calendar');
    await record(booking.title).waitFor();
    await changeFilters('Booking options', ['Booked', 'Checked out', 'Returned']);
    await record(booking.title).waitFor({ state: 'hidden' });
    await heading('No bookings match your filters').waitFor();
    await chooseOption('Booking options', 'Board');
    await page.waitForURL(url => url.searchParams.get('view') === 'kanban');
    await heading('No bookings match your filters').waitFor();
    await resetFilters();
    await record(booking.title).waitFor();
    await chooseOption('Booking options', 'List');
    await record(booking.title).waitFor();
    results.push('1440px Equipment Bookings: legacy Calendar URL opens List, filter persists across List and Board');

    await navigate('/requests?view=calendar&workView=all');
    await record(request.title).waitFor();
    await record(archivedRequest.title).waitFor({ state: 'hidden' });
    let releaseArchive;
    archiveResponse = new Promise(resolve => { releaseArchive = resolve; });
    try {
      await changeFilters('Request options', ['Not started', 'In progress', 'Archived']);
    } finally {
      releaseArchive();
      archiveResponse = undefined;
    }
    await record(archivedRequest.title).waitFor();
    await record(request.title).waitFor({ state: 'hidden' });
    await changeFilters('Request options', [], { label: 'Due date', start: '2026-11-20', end: '2026-11-20' });
    await heading('No requests match your filters').waitFor();
    await record(archivedRequest.title).waitFor({ state: 'hidden' });
    await resetFilters();
    await record(request.title).waitFor();
    results.push('1440px Requests: legacy Calendar URL opens List, status and inclusive date filters compose, Archived loads when selected');

    await navigate('/venues?view=calendar');
    await record(venue.title).waitFor();
    await changeFilters('Venue booking options', [], { label: 'Booking date', start: '2026-11-18', end: '2026-11-18' });
    await heading('No venue bookings match your filters').waitFor();
    await record(venue.title).waitFor({ state: 'hidden' });
    await changeFilters('Venue booking options', [], { label: 'Booking date', start: '2026-11-17', end: '2026-11-17' });
    await record(venue.title).waitFor();
    await capture('venue-occurrence-filtered-1440');
    results.push('1440px Venue Bookings: legacy Calendar URL opens List, date filter matches recurring occurrences');

    // Venue rows keep booking details compact; the phase is represented by its group header. This fixture is read-only for the manager role, so it exposes no approval action.
    await navigate('/venues?view=list');
    await page.getByText('Booked', { exact: true }).waitFor();
    await record(venue.title).waitFor();
    if (await page.getByRole('button', { name: 'Approve Studio venue series', exact: true }).count()) throw new Error('Read-only venue row exposed an approval action');
    await chooseOption('Venue booking options', 'Attention');
    await page.waitForURL(url => url.searchParams.get('workView') === 'attention');
    await record(venue.title).waitFor();
    await navigate('/bookings?view=list');
    await record(booking.title).waitFor();
    await chooseOption('Booking options', 'Attention');
    await page.waitForURL(url => url.searchParams.get('workView') === 'attention');
    await heading('No bookings match your filters').waitFor();
    await resetFilters();
    await record(booking.title).waitFor();
    if (new URL(page.url()).searchParams.has('workView')) throw new Error('Reset left the Attention scope in the URL');
    results.push('1440px Venue bookings: phase group label, read-only approval access, URL-backed Attention scope, Reset restores All');

    includeDetailFixtures = true;
    const detailCases = [
      { path: '/equipment', trigger: 'Equipment options', statuses: ['Available', 'Booked', 'Booked out'], checked: [], unfiltered: equipment.name, title: maintenance.name, panel: 'Equipment details' },
      { path: '/requests', trigger: 'Request options', statuses: ['Not started', 'In progress', 'Completed'], unfiltered: request.title, title: completed.title, panel: 'Request details' },
      { path: '/bookings', trigger: 'Booking options', statuses: ['Booked', 'Checked out', 'Returned'], unfiltered: booking.title, title: returned.title, panel: 'Booking details' },
      { path: '/venues', trigger: 'Venue booking options', statuses: ['Booked', 'In progress', 'Rejected'], unfiltered: venue.title, title: rejected.title, panel: 'Booking details' },
    ];
    for (const width of [390, 1440]) {
      await page.setViewportSize({ width, height: 844 });
      for (const test of detailCases) await verifyDetailReturn(test, width);
    }

    await page.setViewportSize({ width: 390, height: 844 });
    await navigate('/work?view=month&types=equipment');
    const search = page.getByRole('textbox', { name: 'Search work', exact: true });
    await search.fill('Returned studio');
    const agenda = page.getByRole('region', { name: 'Agenda', exact: true });
    const event = agenda.getByRole('link', { name: /Returned studio equipment.*Equipment collection/i });
    await event.waitFor();
    const calendarSource = page.url();
    await event.click();
    await page.getByRole('link', { name: /^Back/ }).click();
    await page.waitForURL(calendarSource);
    await event.waitFor();
    if (await search.inputValue() !== 'Returned studio') throw new Error('Calendar detail return cleared search');
    await agenda.getByText(booking.title).waitFor({ state: 'hidden' });
    results.push('390px Work: selected type, search and calendar view survive a detail round trip');

    await navigate('/equipment');
    await record(equipment.name).waitFor();
    await changeFilters('Equipment options', ['Available', 'Booked', 'Booked out', 'Maintenance']);
    await heading('No equipment matches your filters').waitFor();
    await page.reload({ waitUntil: 'commit' });
    await heading('No equipment matches your filters').waitFor();
    await resetFilters();
    await record(equipment.name).waitFor();
    results.push('390px Equipment: explicitly empty selection survives reload and Reset restores default statuses');
  } catch (error) {
    await capture('failure').catch(() => undefined);
    throw error;
  } finally {
    await cdp.detach();
    page.off('pageerror', recordError);
    await page.close();
  }
  if (pageErrors.length) throw new Error(`Browser exceptions: ${pageErrors.join('; ')}`);
  if (missing.size) throw new Error(`Missing fixtures: ${[...missing].join(', ')}`);
  return { passed: results };
}
