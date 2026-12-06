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
  const emptyOperations = new Set(['checklists.list', 'overview.scheduledMessages', 'requests.listAssignedIds', 'requests.listAssignees', 'streams.list', 'streams.listZoomMeetings', 'telegram.listGroups', 'users.all', 'users.checklistAssignees', 'users.invitations', 'users.memberTypes', 'users.requestAssignees', 'venues.list', 'venues.listEvents', 'notification-settings.templates']);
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
    else if (key === 'notification-settings.destinationReviews') json = { items: [], nextCursor: null };
    else if (key === 'discussion.listComments' || key === 'discussion.listActivity') json = { items: [], nextCursor: null };
    else if (key === 'streams.getYouTubeConnection' || key === 'streams.getZoomConnection') json = null;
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
      await drawer.getByLabel(`${range.label} timeline start date`, { exact: true }).fill(range.start);
      await drawer.getByLabel(`${range.label} timeline end date`, { exact: true }).fill(range.end);
    }
    await drawer.getByRole('button', { name: 'Done', exact: true }).click();
    await drawer.waitFor({ state: 'hidden' });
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
      await button('Done').click();
      await page.getByRole('dialog').waitFor({ state: 'hidden' });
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
    await verifyEmptyList({ key: 'equipment.list', path: '/equipment?view=list', trigger: 'Filter equipment', statuses: ['Available', 'Booked', 'Maintenance'], row: equipment.name, filtered: 'No equipment matches your filters', empty: 'No equipment yet', image: 'equipment-filtered-390' });
    await verifyEmptyList({ key: 'bookings.list', path: '/bookings?view=list', trigger: 'Filter bookings', statuses: ['Booked', 'Checked out', 'Returned'], row: booking.title, filtered: 'No bookings match your filters', empty: 'No bookings yet', image: 'bookings-filtered-390' });

    await page.setViewportSize({ width: 1440, height: 900 });
    await navigate('/bookings?view=list');
    await record(booking.title).waitFor();
    await changeFilters('Filter bookings', ['Booked', 'Checked out', 'Returned']);
    await button('Calendar').click();
    await button('Next month').waitFor();
    await record(booking.title).waitFor({ state: 'hidden' });
    await heading('No bookings match your filters').waitFor();
    await capture('bookings-calendar-filtered-1440');
    await button('Next month').click();
    await heading('December 2026').waitFor();
    await resetFilters();
    await heading('December 2026').waitFor();
    await button('Previous month').click();
    await record(booking.title).waitFor();
    results.push('1440px Equipment Bookings: status persists across List to Calendar, reset preserves month');

    await navigate('/requests?view=calendar&workView=all');
    await record(request.title).waitFor();
    await record(archivedRequest.title).waitFor({ state: 'hidden' });
    let releaseArchive;
    archiveResponse = new Promise(resolve => { releaseArchive = resolve; });
    try {
      await changeFilters('Filter requests', ['Not started', 'In progress', 'Archived']);
    } finally {
      releaseArchive();
      archiveResponse = undefined;
    }
    await record(archivedRequest.title).waitFor();
    await record(request.title).waitFor({ state: 'hidden' });
    await changeFilters('Filter requests', [], { label: 'Request', start: '2026-11-20', end: '2026-11-20' });
    await heading('No requests match your filters').waitFor();
    await record(archivedRequest.title).waitFor({ state: 'hidden' });
    await resetFilters();
    await record(request.title).waitFor();
    results.push('1440px Requests Calendar: status and inclusive date filters compose, Archived loads when selected');

    await navigate('/venues?view=calendar');
    const month = page.getByRole('grid', { name: 'Month calendar', exact: true });
    const events = month.getByText(venue.title, { exact: true });
    await events.first().waitFor();
    if (await events.count() !== 1) throw new Error('Venue Calendar should include only the future occurrence with default statuses.');
    await changeFilters('Filter venue bookings', ['Booked', 'In progress', 'Completed'], { label: 'Booking', start: '2026-11-20', end: '2026-11-20' });
    await heading('No venue bookings match your filters').waitFor();
    await events.first().waitFor({ state: 'hidden' });
    await changeFilters('Filter venue bookings', [], { label: 'Booking', start: '2026-11-17', end: '2026-11-17' });
    await events.waitFor();
    await capture('venue-calendar-occurrence-filtered-1440');
    results.push('1440px Venue Calendar: selected status and date match the same recurring occurrence');

    // Row state and attention scopes: the pending venue booking is two days out, so it names its phase and the approval it needs.
    await navigate('/venues?view=list');
    await page.getByRole('button', { name: /^Studio venue series.*Booked.*Needs approval/s }).waitFor();
    await button('Attention').click();
    await page.waitForURL(url => url.searchParams.get('workView') === 'attention');
    await record(venue.title).waitFor();
    await navigate('/bookings?view=list');
    await record(booking.title).waitFor();
    await button('Attention').click();
    await page.waitForURL(url => url.searchParams.get('workView') === 'attention');
    await heading('No bookings match your filters').waitFor();
    await resetFilters();
    await record(booking.title).waitFor();
    if (new URL(page.url()).searchParams.has('workView')) throw new Error('Reset left the Attention scope in the URL');
    results.push('1440px Venue and Equipment bookings: phase and approval badges on rows, URL-backed Attention scope, Reset restores All');

    includeDetailFixtures = true;
    const detailCases = [
      { path: '/equipment', trigger: 'Filter equipment', statuses: ['Available', 'Booked', 'Booked out'], checked: [], unfiltered: equipment.name, title: maintenance.name, panel: 'Equipment details' },
      { path: '/requests', trigger: 'Filter requests', statuses: ['Not started', 'In progress', 'Completed'], unfiltered: request.title, title: completed.title, panel: 'Request details' },
      { path: '/bookings', trigger: 'Filter bookings', statuses: ['Booked', 'Checked out', 'Returned'], unfiltered: booking.title, title: returned.title, panel: 'Booking details' },
      { path: '/venues', trigger: 'Filter venue bookings', statuses: ['Booked', 'In progress', 'Rejected'], unfiltered: venue.title, title: rejected.title, panel: 'Booking details' },
    ];
    for (const width of [390, 1440]) {
      await page.setViewportSize({ width, height: 844 });
      for (const test of detailCases) await verifyDetailReturn(test, width);
    }

    await page.setViewportSize({ width: 390, height: 844 });
    await navigate('/bookings?view=calendar');
    await heading('November 2026').waitFor();
    await changeFilters('Filter bookings', ['Booked', 'Checked out', 'Returned']);
    const search = page.getByRole('textbox', { name: 'Search equipment bookings', exact: true });
    await search.fill('Returned studio');
    // The app labels days `Friday 20 November 2026` independent of the browser locale (formatLongDate).
    const dayLabel = await page.evaluate(value => {
      const parts = new Intl.DateTimeFormat('en-US', { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' }).formatToParts(new Date(value));
      const pick = type => parts.find(part => part.type === type).value;
      return `${pick('weekday')} ${pick('day')} ${pick('month')} ${pick('year')}`;
    }, checkedOutDate);
    const day = page.getByRole('button', { name: `${dayLabel}, 1 item`, exact: true });
    await day.click();
    const preview = page.getByRole('dialog').filter({ has: heading(dayLabel) });
    const event = preview.getByRole('link').filter({ hasText: returned.title });
    const calendarSource = page.url();
    await event.click();
    await page.getByRole('link', { name: /^Back/ }).click();
    await page.waitForURL(calendarSource);
    await expectFocus(page.locator('#main-content'));
    await heading('November 2026').waitFor();
    if (await search.inputValue() !== 'Returned studio') throw new Error('Calendar detail return cleared search');
    await day.click();
    await event.waitFor();
    await preview.getByText(booking.title, { exact: true }).waitFor({ state: 'hidden' });
    results.push('390px Equipment Bookings calendar: view, status and search survive visible Back, with focus returned to the collection');

    await navigate('/equipment');
    await record(equipment.name).waitFor();
    await changeFilters('Filter equipment', ['Available', 'Booked', 'Booked out', 'Maintenance']);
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
