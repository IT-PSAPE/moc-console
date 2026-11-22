// Exercise Work against a compiled loopback Console with independent API fixtures.
async (page) => {
  const origin = new URL(page.url()).origin;
  if (!/^http:\/\/127\.0\.0\.1:\d+$/.test(origin)) throw new Error('Use an isolated loopback preview.');
  const workspaceId = 'work-fixture';
  const now = '2026-11-22T01:00:00Z';
  const date = '2026-11-21T14:00:00Z';
  const user = { id: 'work-user', email: 'work@example.test', name: 'Work', surname: 'Tester', emailVerified: true, image: null };
  const role = { id: 'work-viewer', name: 'Viewer', can_read: true, can_create: false, can_update: false, can_delete: false };
  const request = { id: 'work-request', title: 'Sunday production request', status: 'not_started', category: 'video', categoryName: 'Video', createdAt: date, updatedAt: date, dueDate: '2026-11-22', requestedBy: 'Media', who: '', what: '', when: '', where: '', why: '', how: '', flow: '' };
  const archivedRequest = { ...request, id: 'work-request-archived', title: 'Archived studio request', status: 'archived' };
  const booking = { id: 'work-booking', title: 'Camera kit for choir rehearsal', trackingCode: 'KIT123', bookedBy: 'Media', duration: '1 hour', status: 'booked', checkedOutDate: '2026-11-22T15:00:00Z', expectedReturnAt: '2026-11-22T16:00:00Z', returnedDate: null, items: [], createdAt: date, updatedAt: date };
  const startsAt = '2026-11-22T17:00:00Z';
  const endsAt = '2026-11-22T18:00:00Z';
  const venue = { id: 'work-venue', workspaceId, title: 'Choir practice', trackingCode: 'VEN123', requestedBy: 'Media', venueId: 'work-hall', venueName: 'Hall', eventId: 'work-choir', eventName: 'Choir', eventOther: null, status: 'auto', startsAt, endsAt, recurrence: null, occurrences: [{ index: 0, startsAt, endsAt, slots: [] }], createdAt: date, updatedAt: date };
  const responses = {
    'users.getProfile': { ...user, avatarUrl: null },
    'users.getPreferences': { defaultCalendarView: 'week', overviewItemKinds: ['request', 'equipment', 'venue'] },
    'workspaces.directory': { workspaces: [{ id: workspaceId, name: 'Work Test', slug: workspaceId, description: null }], memberships: [{ workspaceId, userId: user.id, role }] },
    'requests.list': [request],
    'requests.getById': request,
    'requests.listArchived': [archivedRequest],
    'users.requestAssignees': [],
    'equipment.list': [],
    'bookings.list': [booking],
    'venueBookings.list': [venue],
    'requests.listCategories': [{ id: 'video', key: 'video', name: 'Video', description: null, active: true }],
    'venues.list': [{ id: venue.venueId, name: 'Hall', active: true }],
    'venues.listEvents': [{ id: venue.eventId, name: 'Choir', active: true }],
    'requests.listAssignedIds': [],
    'requests.listAssignees': {},
    'streams.list': [],
    'streams.listZoomMeetings': [],
    'streams.getYouTubeConnection': null,
    'streams.getZoomConnection': null,
    'checklists.list': [],
    'discussion.listActivity': { items: [], nextCursor: null },
    'discussion.listComments': { items: [], nextCursor: null },
    'notification-settings.get': { workspaceId, timezone: 'Africa/Johannesburg', dateFormat: 'day-month-year-time' },
  };
  const errors = [];
  const missing = new Set();
  const operations = [];
  const unavailable = new Set(['requests.list', 'requests.listCategories', 'venueBookings.list']);
  let unblockRequests;
  let deferredRequests = new Promise(resolve => { unblockRequests = resolve; });
  function capturePageError(error) { errors.push(error.message); }
  async function routeApi(route) {
    const path = new URL(route.request().url()).pathname;
    if (path === '/api/auth/get-session') return route.fulfill({ json: { session: { id: 'work-session', userId: user.id, expiresAt: '2099-01-01T00:00:00Z' }, user } });
    const key = `${path.split('/').pop()}.${route.request().postDataJSON()?.operation}`;
    if (!Object.hasOwn(responses, key)) {
      missing.add(key);
      return route.fulfill({ status: 500, json: { error: { code: 'fixture_missing', message: key } } });
    }
    operations.push(key);
    if (key === 'requests.list' && deferredRequests) await deferredRequests;
    if (unavailable.has(key)) return route.fulfill({ status: 503, json: { error: { code: 'unavailable', message: `The ${key} source is temporarily unavailable.` } } });
    return route.fulfill({ json: responses[key] });
  }

  const results = [];
  const work = page.getByRole('heading', { name: 'Work', level: 1, exact: true });
  const agenda = page.getByRole('region', { name: 'Agenda', exact: true });
  const equipment = agenda.getByRole('link', { name: /Camera kit.*Equipment collection/i });
  const retryRequests = page.getByRole('button', { name: 'Retry requests', exact: true });
  const retryVenue = page.getByRole('button', { name: 'Retry venue bookings', exact: true });
  const retryTypes = page.getByRole('button', { name: 'Retry request types', exact: true });
  const workSchedule = page.getByRole('group', { name: 'Work schedule', exact: true });
  const requestsRecovered = page.getByRole('status').filter({ hasText: 'Finished loading requests.' });
  const calendar = page.getByRole('group', { name: 'Week calendar', exact: true });
  const today = page.getByRole('button', { name: 'Today', exact: true });

  function isRequestsListCall(request) {
    return new URL(request.url()).pathname.endsWith('/requests') && request.postDataJSON()?.operation === 'list';
  }

  async function verifyRevealed(day) {
    const selected = calendar.locator(`[data-calendar-range-day="${day}"]`);
    await selected.waitFor();
    await selected.evaluate(element => {
      const scroll = element.closest('[data-calendar-range-root]');
      const viewport = scroll.getBoundingClientRect();
      const gutter = scroll.querySelector('[data-calendar-range-gutter]').getBoundingClientRect();
      const box = element.getBoundingClientRect();
      if (box.left < gutter.right - 1 || box.right > viewport.left + scroll.clientLeft + scroll.clientWidth + 1) {
        throw new Error(`Selected day clipped or offscreen: ${JSON.stringify({ day: box, viewport, gutter, offset: scroll.scrollLeft })}`);
      }
    });
  }

  async function verifyPinnedGutters() {
    await calendar.evaluate(element => {
      const viewport = element.getBoundingClientRect();
      const header = element.querySelector('[data-calendar-range-header]');
      const allDay = element.querySelector('[data-calendar-range-gutter]');
      const time = element.querySelector('[data-calendar-range-time-gutter]');
      const headerBox = header.getBoundingClientRect();
      const allDayBox = allDay.getBoundingClientRect();
      const timeBox = time.getBoundingClientRect();
      const left = viewport.left + element.clientLeft;
      const top = viewport.top + element.clientTop;
      if (Math.abs(headerBox.top - top) > 1 || Math.abs(allDayBox.left - left) > 1 || Math.abs(timeBox.left - left) > 1) {
        throw new Error(`Calendar header or gutter moved: ${JSON.stringify({ viewport, headerBox, allDayBox, timeBox, left: element.scrollLeft, top: element.scrollTop })}`);
      }
      if (!time.contains(document.elementFromPoint(left + 12, headerBox.bottom + 12))) {
        throw new Error('Calendar events cover the pinned hour labels');
      }
    });
  }

  async function verifyCollections(width) {
    const hasTouch = width < 768;
    const context = await page.context().browser().newContext({ viewport: { width, height: 844 }, hasTouch, colorScheme: 'light', reducedMotion: 'reduce', timezoneId: 'Africa/Johannesburg' });
    const collectionPage = await context.newPage();
    collectionPage.on('pageerror', capturePageError);
    await context.route('**/api/**', routeApi);
    const workPath = '/work?view=agenda&types=request&q=production';
    const button = name => collectionPage.getByRole('button', { name, exact: true });
    const heading = name => collectionPage.getByRole('heading', { name, exact: true, level: 1 });
    // Desktop widths use the Work sidebar; phones reach the same destinations from the More sheet.
    const nav = hasTouch
      ? collectionPage.getByRole('dialog', { name: 'More', exact: true })
      : collectionPage.getByRole('navigation', { name: 'Work navigation', exact: true });
    const links = nav.getByRole('link');
    const focused = collectionPage.locator(':focus');
    const workSearch = collectionPage.getByRole('textbox', { name: 'Search work', exact: true });
    const collections = [
      { label: 'Requests', route: '/requests', heading: 'Requests', item: request.title, filter: 'Filter requests' },
      { label: 'Equipment bookings', route: '/bookings', heading: 'Equipment bookings', item: booking.title, filter: 'Filter bookings' },
      { label: 'Venue bookings', route: '/venues', heading: 'Venue bookings', item: venue.title, filter: 'Filter venue bookings' },
    ];
    const expectedLinks = hasTouch ? collections.map(collection => collection.route) : ['/work', ...collections.map(collection => collection.route)];

    async function openNav() {
      if (!hasTouch) return;
      await button('More').tap();
      await nav.waitFor();
    }

    try {
      await collectionPage.clock.setFixedTime(new Date(now));
      await collectionPage.goto(origin + workPath);
      const workRecord = collectionPage.getByRole('link', { name: /Sunday production request/ });
      await workRecord.waitFor();
      await workSearch.waitFor();
      const returnUrl = collectionPage.url();
      if (width === 820) {
        await workRecord.click();
        await heading(request.title).waitFor();
        if (await button('More request actions').count()) throw new Error('A read-only user gained request actions');
        await collectionPage.getByRole('link', { name: 'Back', exact: true }).click();
        await collectionPage.waitForURL(returnUrl);
        await workSearch.waitFor();
      }
      await collectionPage.screenshot({ path: `output/playwright/work-collections-${width}-closed.png` });
      await openNav();
      const briefs = await links.evaluateAll(elements => elements.map(element => {
        const rect = element.getBoundingClientRect();
        return { href: element.getAttribute('href'), current: element.getAttribute('aria-current'), visible: rect.left >= 0 && rect.right <= innerWidth && rect.top >= 0 && rect.bottom <= innerHeight, height: rect.height };
      }));
      const workGroup = hasTouch ? briefs.slice(0, 3) : briefs.slice(0, 4);
      if (workGroup.length !== expectedLinks.length || workGroup.some((link, index) => link.href !== expectedLinks[index] || !link.visible || (hasTouch && link.height < 44))) {
        throw new Error(`${width}px Work navigation is clipped or has unusable links: ${JSON.stringify(briefs)}`);
      }
      if (!hasTouch && workGroup[0].current !== 'page') throw new Error('Calendar is not the current Work destination on /work');
      if (hasTouch && briefs.some(link => link.current === 'page')) throw new Error('More marked a destination current on /work');
      await collectionPage.screenshot({ path: `output/playwright/work-collections-${width}-open.png` });
      if (hasTouch) {
        await collectionPage.keyboard.press('Escape');
        await nav.waitFor({ state: 'hidden' });
      }
      for (const collection of collections) {
        const archivedReads = operations.filter(key => key === 'requests.listArchived').length;
        await openNav();
        const link = nav.getByRole('link', { name: collection.label, exact: true });
        if (hasTouch) await link.tap();
        else {
          // Reach each destination by keyboard alone.
          await link.focus();
          await link.and(focused).waitFor();
          await collectionPage.keyboard.press('Enter');
        }
        await collectionPage.waitForURL(url => url.pathname === collection.route);
        await heading(collection.heading).waitFor();
        const item = collectionPage.getByText(collection.item, { exact: true });
        await item.waitFor();
        await button(collection.filter).waitFor();
        if (!hasTouch) {
          const current = nav.getByRole('link', { name: collection.label, exact: true });
          if (await current.getAttribute('aria-current') !== 'page') throw new Error(`${collection.label} is not marked current in the Work sidebar`);
          if (await nav.getByRole('link', { name: 'Calendar', exact: true }).getAttribute('aria-current') === 'page') throw new Error('Calendar stayed current on a collection page');
          await heading(collection.heading).and(focused).waitFor();
          await collectionPage.keyboard.press('Tab');
          await collectionPage.getByRole('textbox', { name: /^Search/ }).and(focused).waitFor();
        }
        if (width === 390 && collection.route === '/requests') {
          const archived = collectionPage.getByText(archivedRequest.title, { exact: true });
          if (await archived.count() || operations.filter(key => key === 'requests.listArchived').length !== archivedReads) throw new Error('Requests loaded its archive before the Archived filter was selected');
          await button(collection.filter).tap();
          const drawer = collectionPage.getByRole('dialog');
          await drawer.getByRole('checkbox', { name: 'Archived', exact: true }).tap();
          await drawer.getByRole('button', { name: 'Done', exact: true }).tap();
          await archived.waitFor();
          if (operations.filter(key => key === 'requests.listArchived').length !== archivedReads + 1) throw new Error('The Archived filter did not load archived requests once');
          await collectionPage.screenshot({ path: 'output/playwright/work-collections-request-archive-390.png' });
        }
        if (width === 820) {
          await button('Calendar').click();
          await collectionPage.waitForURL(url => url.pathname === collection.route && url.searchParams.get('view') === 'calendar');
          await collectionPage.getByRole('group', { name: 'Month calendar', exact: true }).waitFor();
          await button('List').click();
          await item.waitFor();
        }
        await collectionPage.goBack();
        await collectionPage.waitForURL(returnUrl);
        await workSearch.waitFor();
        if (await workSearch.inputValue() !== 'production') throw new Error('Returning to Work lost the search filter');
      }
    } finally {
      await context.close();
    }
  }

  const cdp = await page.context().newCDPSession(page);
  await page.unroute('**/api/**');
  await page.route('**/api/**', routeApi);
  page.on('pageerror', capturePageError);
  try {
    await page.clock.setFixedTime(new Date(now));
    await cdp.send('Emulation.setTimezoneOverride', { timezoneId: 'America/Los_Angeles' });
    await page.setViewportSize({ width: 390, height: 844 });
    await page.emulateMedia({ colorScheme: 'dark', reducedMotion: 'reduce' });
    await page.goto(`${origin}/work?view=agenda&types=equipment`);
    await work.waitFor();
    await equipment.waitFor();
    if (await page.getByRole('alert').count() || await page.getByRole('status', { name: 'Loading', exact: true }).count()) throw new Error('A hidden source blocks the equipment agenda');
    unblockRequests();
    deferredRequests = null;
    await page.getByRole('button', { name: 'All', exact: true }).click();
    await Promise.all([equipment.waitFor(), retryRequests.waitFor(), retryVenue.waitFor(), retryTypes.waitFor()]);
    await page.screenshot({ path: 'output/playwright/work-partial-failures-phone.png' });

    deferredRequests = new Promise(resolve => { unblockRequests = resolve; });
    const retryStart = operations.length;
    await retryRequests.focus();
    await Promise.all([page.waitForRequest(isRequestsListCall), page.keyboard.press('Enter')]);
    const pendingRetry = retryRequests.and(page.locator('[aria-busy="true"][aria-disabled="true"]')).filter({ hasText: 'Retrying' });
    await pendingRetry.waitFor();
    if (!await pendingRetry.evaluate(element => document.activeElement === element)) throw new Error('The pending retry dropped keyboard focus');
    await page.keyboard.press('Enter');
    if (!await equipment.isVisible() || await retryVenue.isDisabled() || await retryTypes.isDisabled()) throw new Error('A targeted retry blocked independent sources');
    await page.screenshot({ path: 'output/playwright/work-retry-pending-phone.png' });
    unblockRequests();
    deferredRequests = null;
    await retryRequests.and(page.locator(':not([aria-busy])')).waitFor();
    if (!await retryRequests.evaluate(element => document.activeElement === element) || await requestsRecovered.count()) throw new Error('A failed retry lost focus or announced success');
    if (operations.slice(retryStart).join() !== 'requests.list') throw new Error(`Failed retry duplicated or reloaded unrelated resources: ${operations.slice(retryStart)}`);

    deferredRequests = new Promise(resolve => { unblockRequests = resolve; });
    const exactRetryStart = operations.length;
    await Promise.all([page.waitForRequest(isRequestsListCall), page.keyboard.press('Space')]);
    await pendingRetry.waitFor();
    unavailable.delete('requests.list');
    unblockRequests();
    deferredRequests = null;
    await agenda.getByRole('link', { name: /Sunday production request/ }).waitFor();
    await retryRequests.waitFor({ state: 'hidden' });
    await requestsRecovered.waitFor();
    if (!await workSchedule.evaluate(element => document.activeElement === element)) throw new Error('A successful focused retry did not take focus to the work schedule');
    if (operations.slice(exactRetryStart).join() !== 'requests.list') throw new Error(`Retry reloaded unrelated resources: ${operations.slice(exactRetryStart)}`);
    await page.screenshot({ path: 'output/playwright/work-retry-complete-phone.png' });
    await Promise.all([equipment.waitFor(), retryVenue.waitFor(), retryTypes.waitFor()]);
    const filterRetryStart = operations.length;
    unavailable.delete('requests.listCategories');
    await retryTypes.click();
    await retryTypes.waitFor({ state: 'hidden' });
    if (operations.slice(filterRetryStart).join() !== 'requests.listCategories') throw new Error('Request-type recovery reloaded unrelated resources');
    await page.getByRole('button', { name: 'Venue', exact: true }).click();
    await agenda.getByText('No available work items', { exact: true }).waitFor();
    await equipment.waitFor({ state: 'hidden' });
    unavailable.delete('venueBookings.list');
    await retryVenue.click();
    await agenda.getByRole('link', { name: /Choir practice/ }).waitFor();
    results.push('Hidden failures and pending data stay out of Equipment. All retains healthy work while requests, request types, and venue bookings recover independently. A pending or failed keyboard retry retains focus. Success focuses Work schedule and announces the restored source.');

    for (const width of [820, 390, 320, 1440]) await verifyCollections(width);
    results.push('Work reaches all three collections from its sidebar by keyboard at 820px and 1440px and from the More sheet by touch at 320px and 390px. The existing collection calendars, Archived filter, and contextual return all work for a read-only member.');

    for (const [timezoneId, todayDate, colorScheme, width] of [
      ['America/Los_Angeles', '2026-10-21', 'dark', 390],
      ['Africa/Johannesburg', '2026-10-22', 'light', 320],
    ]) {
      await cdp.send('Emulation.setTimezoneOverride', { timezoneId });
      await page.emulateMedia({ colorScheme });
      await page.setViewportSize({ width, height: 844 });
      await page.goto(`${origin}/work?view=week`);
      await verifyRevealed(todayDate);
      await verifyPinnedGutters();
      await calendar.evaluate(element => { element.scrollLeft = 0; });
      const workSearchInput = page.getByRole('textbox', { name: 'Search work', exact: true });
      await workSearchInput.fill('choir');
      await page.getByRole('region', { name: 'Agenda', exact: true }).waitFor();
      await workSearchInput.fill('');
      await calendar.waitFor();
      await today.focus();
      await today.press('Enter');
      await verifyRevealed(todayDate);
      await verifyPinnedGutters();
      await page.screenshot({ path: `output/playwright/work-week-today-${width}-${colorScheme}.png` });

      await page.goto(`${origin}/work?view=week&date=2026-11-19`);
      await verifyRevealed('2026-10-19');
      await calendar.evaluate(element => {
        element.scrollLeft = element.scrollWidth;
        element.scrollTop = 9 * 128;
      });
      await verifyPinnedGutters();
      await page.getByRole('button', { name: 'Previous week', exact: true }).click();
      await verifyRevealed('2026-10-12');
      await page.goto(`${origin}/work?view=day`);
      const day = page.getByRole('group', { name: 'Day calendar', exact: true });
      await day.waitFor();
      if (await day.evaluate(element => element.scrollLeft || element.scrollWidth - element.clientWidth > 1)) throw new Error('Day view began scrolling horizontally');
      await today.click();
      await page.waitForURL(url => url.searchParams.get('date') === todayDate.replace('-10-', '-11-'));
      results.push({ timezoneId, width, colorScheme, result: 'Initial, Today and date navigation reveal the selected day clear of the pinned hour gutter. Dates and hour labels stay visible while scrolling. Searching lists matches in agenda form and clearing it returns to the calendar. Day view remains within its viewport.' });
    }
  } finally {
    unblockRequests();
    await page.unrouteAll({ behavior: 'wait' });
    page.off('pageerror', capturePageError);
    await cdp.send('Emulation.setTimezoneOverride', { timezoneId: '' });
    await cdp.detach();
  }
  if (missing.size || errors.length) throw new Error(`Unexpected Work errors: ${JSON.stringify({ missing: [...missing], errors })}`);
  return { results, missing: [...missing], errors };
}
