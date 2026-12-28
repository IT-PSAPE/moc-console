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
    'requests.listCategories': [{ id: 'video', key: 'video', name: 'Video', description: null, active: true }, { id: 'photo', key: 'photo', name: 'Photography', description: null, active: true }],
    'venues.list': [{ id: venue.venueId, name: 'Hall', active: true }],
    'venues.listEvents': [{ id: venue.eventId, name: 'Choir', active: true }],
    'requests.listAssignedIds': [],
    'requests.listAssignees': {},
    'streams.list': [],
    'streams.listZoomMeetings': [], 'streams.listProviderCreateAttempts': [],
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
  const pendingOperations = new Map();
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
    pendingOperations.set(key, (pendingOperations.get(key) ?? 0) + 1);
    try {
      if (key === 'requests.list' && deferredRequests) await deferredRequests;
      if (unavailable.has(key)) return await route.fulfill({ status: 401, json: { error: { code: 'unauthorized', message: 'Your session is no longer authorized.' } } });
      return await route.fulfill({ json: responses[key] });
    } finally {
      const pending = (pendingOperations.get(key) ?? 1) - 1;
      if (pending > 0) pendingOperations.set(key, pending);
      else pendingOperations.delete(key);
    }
  }

  const results = [];
  const work = page.getByRole('heading', { name: 'Work', level: 1, exact: true });
  const agenda = page.getByRole('region', { name: 'Agenda', exact: true });
  const equipment = agenda.getByRole('link', { name: /Camera kit.*Equipment collection/i });
  const notifications = page.getByRole('region', { name: 'Notifications', exact: true });
  const retryGroupedSources = notifications.getByRole('button', { name: 'Retry', exact: true });
  const groupedSourceFailure = notifications.getByText("Some work data couldn't load", { exact: true });
  const allGroupedFailures = notifications.getByText(/requests, venue bookings, request types:/);
  const workSchedule = page.getByRole('group', { name: 'Work schedule', exact: true });
  const requestsRecovered = page.getByRole('status').filter({ hasText: 'Finished loading requests.' });
  const calendar = page.getByRole('group', { name: 'Week calendar', exact: true });
  const today = page.getByRole('button', { name: 'Today', exact: true });

  function isRequestsListCall(request) {
    return new URL(request.url()).pathname.endsWith('/requests') && request.postDataJSON()?.operation === 'list';
  }

  async function focusGroupedRetry() {
    await page.keyboard.press('F6');
    if (!await notifications.evaluate(element => element === document.activeElement)) throw new Error('F6 did not focus the Notifications region');
    for (let index = 0; index < 5; index += 1) {
      if (await retryGroupedSources.count() && await retryGroupedSources.evaluate(element => element === document.activeElement)) return;
      await page.keyboard.press('Tab');
    }
    throw new Error('Keyboard navigation from Notifications did not focus the grouped Retry action');
  }

  async function waitForOperationsToSettle(keys) {
    const startedAt = Date.now();
    while (keys.some(key => pendingOperations.has(key))) {
      if (Date.now() - startedAt > 5000) throw new Error(`API fixture operations did not settle: ${JSON.stringify([...pendingOperations])}`);
      await new Promise(resolve => setTimeout(resolve, 10));
    }
  }

  function countOperations(keys) {
    return keys.reduce((counts, key) => ({ ...counts, [key]: (counts[key] ?? 0) + 1 }), {});
  }

  async function verifyDesktopToolbar() {
    await page.setViewportSize({ width: 1388, height: 775 });
    await page.goto(`${origin}/work?view=week`);
    await calendar.waitFor();
    const scope = page.getByRole('group', { name: 'Work item types', exact: true });
    const navigation = page.getByRole('group', { name: 'Calendar navigation', exact: true });
    const options = page.getByRole('button', { name: 'Work options', exact: true });
    const [scopeBox, navigationBox, optionsBox] = await Promise.all([scope, navigation, options].map(control => control.boundingBox()));
    if (!scopeBox || !navigationBox || !optionsBox
      || scopeBox.x + scopeBox.width >= navigationBox.x || navigationBox.x + navigationBox.width >= optionsBox.x
      || Math.abs(scopeBox.y - optionsBox.y) > 4) {
      throw new Error(`Work toolbar controls are out of order: ${JSON.stringify({ scopeBox, navigationBox, optionsBox })}`);
    }
    const previous = navigation.getByRole('button', { name: 'Previous week', exact: true });
    await previous.focus();
    for (const control of [today, navigation.getByRole('button', { name: 'Next week', exact: true }), options]) {
      await page.keyboard.press('Tab');
      if (!await control.evaluate(element => element === document.activeElement)) throw new Error('Work toolbar tab order does not match the visual order');
    }
    await page.screenshot({ path: 'output/playwright/work-desktop-toolbar.png' });
  }

  async function verifyWorkFilters() {
    const menuButton = page.getByRole('button', { name: 'Work options', exact: true });
    const requestEvent = agenda.getByRole('link', { name: /Sunday production request/ });
    const venueEvent = agenda.getByRole('link', { name: /Choir practice/ });
    const chooseType = name => page.getByRole('group', { name: 'Work item types' }).getByRole('button', { name, exact: true }).click();
    const panel = page.getByRole('dialog', { name: 'Options', exact: true });
    const group = name => panel.getByRole('group', { name, exact: true });

    async function toggle(groupName, optionName, checked) {
      const option = group(groupName).getByRole('checkbox', { name: optionName, exact: true });
      await option.click();
      await option.and(page.locator(`[aria-checked="${checked}"]`)).waitFor();
    }

    async function closeFilter() {
      await page.keyboard.press('Escape');
      await panel.waitFor({ state: 'hidden' });
    }

    async function reset() {
      await menuButton.click();
      await panel.getByRole('button', { name: 'Reset', exact: true }).click();
      await closeFilter();
    }

    await page.goto(`${origin}/work?view=agenda`);
    await Promise.all([requestEvent.waitFor(), venueEvent.waitFor(), equipment.waitFor()]);
    await menuButton.click();
    await toggle('Request types', 'Video', true);
    await closeFilter();
    await Promise.all([requestEvent.waitFor(), venueEvent.waitFor({ state: 'hidden' }), equipment.waitFor({ state: 'hidden' })]);
    await menuButton.click();
    await toggle('Venue locations', venue.venueName, true);
    await closeFilter();
    await Promise.all([requestEvent.waitFor(), venueEvent.waitFor(), equipment.waitFor({ state: 'hidden' })]);

    await chooseType('Requests');
    await menuButton.click();
    await group('Request types').waitFor();
    if (await group('Venue locations').count()) throw new Error('The Requests menu includes venue filters');
    await toggle('Request types', 'Video', false);
    await toggle('Request types', 'Photography', true);
    await closeFilter();
    await requestEvent.waitFor({ state: 'hidden' });
    await reset();
    await requestEvent.waitFor();

    await chooseType('Equipment');
    await equipment.waitFor();
    await menuButton.click();
    await group('View').waitFor();
    if (await panel.getByRole('checkbox').count()) throw new Error('The Equipment options include request or venue filters');
    await closeFilter();
    await chooseType('Venue');
    await venueEvent.waitFor();
    await menuButton.click();
    if (await group('Request types').count()) throw new Error('The Venue menu includes request filters');
    await group('Venue locations').getByRole('checkbox', { name: venue.venueName, checked: true }).waitFor();
    await closeFilter();
    await reset();

    await chooseType('All work');
    await Promise.all([requestEvent.waitFor(), venueEvent.waitFor(), equipment.waitFor()]);
    await menuButton.click();
    await toggle('Venue event types', venue.eventName, true);
    await closeFilter();
    await Promise.all([venueEvent.waitFor(), requestEvent.waitFor({ state: 'hidden' }), equipment.waitFor({ state: 'hidden' })]);
    await reset();
    await Promise.all([requestEvent.waitFor(), venueEvent.waitFor(), equipment.waitFor()]);
  }

  async function verifyPhoneFilters(width) {
    const context = await page.context().browser().newContext({ viewport: { width, height: 844 }, hasTouch: true, reducedMotion: 'reduce', timezoneId: 'Africa/Johannesburg' });
    const phone = await context.newPage();
    phone.on('pageerror', capturePageError);
    await context.route('**/api/**', routeApi);
    const filter = phone.getByRole('button', { name: /^Work options:/ });
    const drawer = phone.getByRole('dialog', { name: 'Options', exact: true });
    const reset = drawer.getByRole('button', { name: 'Reset', exact: true });
    const video = drawer.getByRole('checkbox', { name: 'Video', exact: true });
    const focus = phone.locator(':focus');
    const requestLink = phone.getByRole('region', { name: 'Agenda' }).getByRole('link', { name: /Sunday production request/ });
    const bookingLink = phone.getByRole('region', { name: 'Agenda' }).getByRole('link', { name: /Camera kit.*Equipment collection/i });

    try {
      await phone.clock.setFixedTime(new Date(now));
      await phone.goto(`${origin}/work?view=week&types=request&categories=photo`);
      const navigation = phone.getByRole('group', { name: 'Calendar navigation' });
      await navigation.waitFor();
      await filter.waitFor();
      if (!/Requests · Week · 1 filter/.test(await filter.getAttribute('aria-label'))) throw new Error(`The mobile display summary dropped the active scope or filter at ${width}px`);
      const controls = [...await navigation.getByRole('button').all(), filter];
      for (const control of controls) {
        const box = await control.boundingBox();
        if (!box || box.width < 44 || box.height < 44 || box.x < 0 || box.x + box.width > width) {
          throw new Error(`Work toolbar control has an undersized or clipped touch target at ${width}px: ${JSON.stringify(box)}`);
        }
      }
      await filter.tap();
      await drawer.waitFor();
      const allWork = drawer.getByRole('button', { name: 'All work', exact: true });
      const agendaView = drawer.getByRole('button', { name: 'Agenda', exact: true });
      await allWork.tap();
      await agendaView.tap();
      await drawer.getByRole('checkbox', { name: 'Photography', exact: true }).and(phone.locator('[aria-checked="true"]')).waitFor();
      await drawer.getByRole('button', { name: 'Done', exact: true }).tap();
      await drawer.waitFor({ state: 'hidden' });
      if (!/All work · Agenda · 1 filter/.test(await filter.getAttribute('aria-label'))) throw new Error(`The mobile display summary did not follow type and view changes at ${width}px`);
      await phone.goto(`${origin}/work?view=agenda`);
      await Promise.all([requestLink.waitFor(), bookingLink.waitFor()]);
      await filter.tap();
      await video.tap();
      await video.and(phone.locator('[aria-checked="true"]')).waitFor();
      if (await phone.getByRole('menu').count()) throw new Error('The phone filter still opens a nested menu');
      if (!await reset.evaluate(button => {
        const box = button.getBoundingClientRect();
        return button.contains(document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2));
      })) throw new Error('The active filter obscures Reset');
      await phone.screenshot({ path: `output/playwright/work-filter-sheet-${width}.png` });
      await drawer.getByRole('button', { name: 'Done', exact: true }).tap();
      await drawer.waitFor({ state: 'hidden' });
      await filter.and(focus).waitFor();
      await bookingLink.waitFor({ state: 'hidden' });
      await requestLink.waitFor();
      await filter.press('Enter');
      await drawer.waitFor();
      await video.and(phone.locator('[aria-checked="true"]')).waitFor();
      await reset.tap();
      await video.and(phone.locator('[aria-checked="false"]')).waitFor();
      await phone.keyboard.press('Escape');
      await drawer.waitFor({ state: 'hidden' });
      await filter.and(focus).waitFor();
      await Promise.all([requestLink.waitFor(), bookingLink.waitFor()]);
    } finally {
      await context.close();
    }
  }

  async function verifyShortLandscape() {
    const context = await page.context().browser().newContext({ viewport: { width: 667, height: 320 }, hasTouch: true, reducedMotion: 'reduce', timezoneId: 'Africa/Johannesburg' });
    const landscapePage = await context.newPage();
    landscapePage.on('pageerror', capturePageError);
    await context.route('**/api/**', routeApi);
    const options = landscapePage.getByRole('button', { name: /^Work options:/ });
    const search = landscapePage.getByRole('textbox', { name: 'Search work', exact: true });
    const list = landscapePage.getByRole('region', { name: 'Agenda', exact: true });

    try {
      await landscapePage.clock.setFixedTime(new Date(now));
      await landscapePage.goto(`${origin}/work?view=agenda&types=equipment`);
      await Promise.all([options.waitFor(), search.waitFor(), equipment.waitFor()]);
      const checkout = list.getByRole('link', { name: /Camera kit.*Equipment collection/i });
      await checkout.waitFor();
      const returns = list.getByRole('link', { name: /Camera kit.*Equipment return/i });
      await returns.waitFor();
      const navigation = landscapePage.locator('[data-bottom-navigation]');
      const metrics = await landscapePage.evaluate(() => {
        const toolbar = document.querySelector('[aria-label="Calendar navigation"]');
        const agenda = document.querySelector('[aria-label="Agenda"]');
        const bottom = document.querySelector('[data-bottom-navigation]');
        const search = document.querySelector('[aria-label="Search work"]');
        const options = [...document.querySelectorAll('button')].find(button => button.getAttribute('aria-label')?.startsWith('Work options:'));
        return {
          toolbar: toolbar?.getBoundingClientRect().toJSON(),
          agenda: agenda && { box: agenda.getBoundingClientRect().toJSON(), clientHeight: agenda.clientHeight, scrollHeight: agenda.scrollHeight },
          bottom: bottom?.getBoundingClientRect().toJSON(),
          search: search?.getBoundingClientRect().toJSON(),
          options: options?.getBoundingClientRect().toJSON(),
        };
      });
      const optionBox = metrics.options;
      const searchBox = metrics.search;
      const agendaMetrics = metrics.agenda;
      const bottomBox = metrics.bottom;
      if (!optionBox || optionBox.width < 44 || optionBox.height < 44 || optionBox.top < 0 || optionBox.bottom > 320) throw new Error(`View & filters is not reachable at 667×320: ${JSON.stringify(metrics)}`);
      if (!searchBox || searchBox.width < 44 || searchBox.height < 40 || searchBox.top < 0 || searchBox.bottom > 320) throw new Error(`The scoped Work search is not reachable at 667×320: ${JSON.stringify(metrics)}`);
      if (!agendaMetrics || agendaMetrics.scrollHeight <= agendaMetrics.clientHeight || (bottomBox && agendaMetrics.box.bottom > bottomBox.top + 1)) throw new Error(`The Work agenda does not own a reachable scroll viewport above bottom navigation: ${JSON.stringify(metrics)}`);
      if (await navigation.count() !== 1) throw new Error('Bottom navigation is missing from the short-landscape fixture');
      for (const target of [checkout, returns]) {
        await target.evaluate(element => element.scrollIntoView({ block: 'nearest' }));
        if (!await target.evaluate(element => {
          const box = element.getBoundingClientRect();
          const viewport = element.closest('[aria-label="Agenda"]').getBoundingClientRect();
          const centerX = box.left + box.width / 2;
          const centerY = box.top + box.height / 2;
          const isInsideViewport = centerX >= viewport.left && centerX <= viewport.right && centerY >= viewport.top && centerY <= viewport.bottom;
          const center = isInsideViewport ? document.elementFromPoint(centerX, centerY) : null;
          return isInsideViewport && element.contains(center);
        })) throw new Error(`An agenda row is clipped or blocked after scrolling at 667×320: ${await target.getAttribute('aria-label')}`);
      }
      await landscapePage.screenshot({ path: 'output/playwright/work-short-landscape-667x320.png' });
    } finally {
      await context.close();
    }
  }

  async function verifyPartialWorkLoading() {
    const context = await page.context().browser().newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, reducedMotion: 'reduce', timezoneId: 'Africa/Johannesburg' });
    const loadingPage = await context.newPage();
    loadingPage.on('pageerror', capturePageError);
    await context.route('**/api/**', routeApi);
    const list = loadingPage.getByRole('region', { name: 'Agenda', exact: true });
    const initialSkeleton = list.getByRole('status', { name: 'Loading work items', exact: true });

    try {
      deferredRequests = new Promise(resolve => { unblockRequests = resolve; });
      await loadingPage.clock.setFixedTime(new Date(now));
      await loadingPage.goto(`${origin}/work?view=agenda&types=request`);
      await initialSkeleton.waitFor();
      if (await list.getByText('No work items', { exact: true }).count()) throw new Error('Work showed an empty state while its first source was loading');
      await loadingPage.screenshot({ path: 'output/playwright/work-initial-loading-phone.png' });

      const options = loadingPage.getByRole('button', { name: /^Work options:/ });
      await options.click();
      const drawer = loadingPage.getByRole('dialog', { name: 'Options', exact: true });
      await drawer.getByRole('button', { name: 'All work', exact: true }).click();
      await drawer.getByRole('button', { name: 'Done', exact: true }).click();
      await drawer.waitFor({ state: 'hidden' });

      const checkout = list.getByRole('link', { name: /Camera kit.*Equipment collection/i });
      const venueEvent = list.getByRole('link', { name: /Choir practice/ });
      const loadingMore = list.getByRole('status').filter({ hasText: 'Loading more work items' });
      await Promise.all([checkout.waitFor(), venueEvent.waitFor(), loadingMore.waitFor()]);
      if (await initialSkeleton.count() || await list.getByText('No work items', { exact: true }).count()) throw new Error('Loaded Work rows were replaced by loading or empty content');
      const lastLoadedRow = await list.getByRole('link').last().boundingBox();
      const loadingStatus = await loadingMore.boundingBox();
      if (!lastLoadedRow || !loadingStatus || loadingStatus.top < lastLoadedRow.bottom - 1) throw new Error('Partial-load status displaced or obscured loaded Work rows');
      await loadingPage.screenshot({ path: 'output/playwright/work-partial-load-phone.png' });

      unblockRequests();
      deferredRequests = null;
      await list.getByRole('link', { name: /Sunday production request/ }).waitFor();
      await loadingMore.waitFor({ state: 'hidden' });
      await Promise.all([checkout.waitFor(), venueEvent.waitFor()]);
      results.push('Initial Work loading uses shared row skeletons without an empty flash. When equipment and venue data arrive ahead of requests, a small status stays within the agenda and does not shift loaded rows; the delayed request then joins the list and the status clears.');
    } finally {
      unblockRequests();
      deferredRequests = null;
      await context.close();
    }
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
      { label: 'Requests', route: '/requests', heading: 'Requests', item: request.title, filter: 'Request options' },
      { label: 'Equipment bookings', route: '/bookings', heading: 'Equipment bookings', item: booking.title, filter: 'Booking options' },
      { label: 'Venue bookings', route: '/venues', heading: 'Venue bookings', item: venue.title, filter: 'Venue booking options' },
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
        const options = collectionPage.getByRole('dialog', { name: 'Options', exact: true });
        async function closeOptions() {
          await collectionPage.keyboard.press('Escape');
          await options.waitFor({ state: 'hidden' });
        }
        await button(collection.filter).click();
        const view = options.getByRole('group', { name: 'Collection view', exact: true });
        const board = view.getByRole('button', { name: 'Board', exact: true });
        const list = view.getByRole('button', { name: 'List', exact: true });
        if (await view.getByRole('button').count() !== 2) throw new Error('Expected only List and Board');
        if (hasTouch) await board.tap();
        else {
          await board.focus();
          await board.press('Enter');
        }
        await collectionPage.waitForURL(url => url.pathname === collection.route && url.searchParams.get('view') === 'kanban');
        await board.and(collectionPage.locator('[aria-pressed="true"]')).waitFor();
        await closeOptions();
        await item.waitFor();
        await button(collection.filter).click();
        if (hasTouch) await list.tap(); else await list.click();
        await list.and(collectionPage.locator('[aria-pressed="true"]')).waitFor();
        await closeOptions();
        await item.waitFor();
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
    const initialAgendaBox = await agenda.boundingBox();
    unblockRequests();
    deferredRequests = null;
    const displayOptions = page.getByRole('button', { name: /^Work options:/ });
    await displayOptions.click();
    const optionsDrawer = page.getByRole('dialog', { name: 'Options', exact: true });
    await optionsDrawer.getByRole('button', { name: 'All work', exact: true }).click();
    await optionsDrawer.getByRole('button', { name: 'Done', exact: true }).click();
    await optionsDrawer.waitFor({ state: 'hidden' });
    await Promise.all([equipment.waitFor(), groupedSourceFailure.waitFor(), allGroupedFailures.waitFor()]);
    await waitForOperationsToSettle(['requests.list', 'requests.listCategories', 'venueBookings.list']);
    await page.screenshot({ path: 'output/playwright/work-partial-failures-phone.png' });
    await focusGroupedRetry();
    await retryGroupedSources.waitFor();
    if (await retryGroupedSources.count() !== 1) throw new Error('Concurrent authorization failures were not grouped into one actionable retry notice');
    const failureAgendaBox = await agenda.boundingBox();
    if (!initialAgendaBox || !failureAgendaBox || Math.abs(initialAgendaBox.y - failureAgendaBox.y) > 1 || Math.abs(initialAgendaBox.height - failureAgendaBox.height) > 1) throw new Error('Transient source failures pushed Work items out of place');

    deferredRequests = new Promise(resolve => { unblockRequests = resolve; });
    const retryStart = operations.length;
    await page.evaluate(() => {
      if (window.__workRetryClickHandler) document.removeEventListener('click', window.__workRetryClickHandler, true);
      window.__workRetryClickCount = 0;
      window.__workRetryClickHandler = event => {
        const element = event.target;
        const button = element instanceof Element ? element.closest('button') : null;
        if (button?.textContent?.trim() === 'Retry') window.__workRetryClickCount += 1;
      };
      document.addEventListener('click', window.__workRetryClickHandler, true);
    });
    const firstClickCount = await page.evaluate(() => window.__workRetryClickCount);
    await Promise.all([page.waitForRequest(isRequestsListCall), page.keyboard.press('Enter')]);
    const firstClickCountAfter = await page.evaluate(() => window.__workRetryClickCount);
    if (firstClickCountAfter !== firstClickCount + 1) throw new Error(`One keyboard retry action dispatched ${firstClickCountAfter - firstClickCount} clicks`);
    const pendingRetry = notifications.locator('button[aria-busy="true"]').filter({ hasText: 'Retrying' });
    await pendingRetry.waitFor();
    if (!await pendingRetry.evaluate(element => document.activeElement === element)) throw new Error('The pending retry dropped keyboard focus');
    await page.keyboard.press('Enter');
    const groupedNoticeCount = await notifications.locator('[role="dialog"], [role="alertdialog"]').count();
    if (!await equipment.isVisible() || groupedNoticeCount !== 1) throw new Error(`A grouped retry blocked healthy work or duplicated its notice: ${JSON.stringify({ equipmentVisible: await equipment.isVisible(), groupedNoticeCount })}`);
    await page.screenshot({ path: 'output/playwright/work-retry-pending-phone.png' });
    unblockRequests();
    deferredRequests = null;
    await waitForOperationsToSettle(['requests.list', 'requests.listCategories', 'venueBookings.list']);
    await retryGroupedSources.and(page.locator(':not([aria-busy])')).waitFor();
    if (!await retryGroupedSources.evaluate(element => document.activeElement === element) || await requestsRecovered.count()) throw new Error('A failed grouped retry lost focus or announced success');
    if (operations.slice(retryStart).sort().join() !== 'requests.list,requests.listCategories,venueBookings.list') throw new Error(`A failed grouped retry reloaded unexpected sources: ${operations.slice(retryStart)}`);

    deferredRequests = new Promise(resolve => { unblockRequests = resolve; });
    const exactRetryStart = operations.length;
    const successfulClickCount = await page.evaluate(() => window.__workRetryClickCount);
    await Promise.all([page.waitForRequest(isRequestsListCall), page.keyboard.press('Space')]);
    const successfulClickCountAfter = await page.evaluate(() => window.__workRetryClickCount);
    if (successfulClickCountAfter !== successfulClickCount + 1) throw new Error(`One successful keyboard retry action dispatched ${successfulClickCountAfter - successfulClickCount} clicks`);
    await pendingRetry.waitFor();
    unavailable.delete('requests.list');
    unavailable.delete('requests.listCategories');
    unavailable.delete('venueBookings.list');
    unblockRequests();
    deferredRequests = null;
    await waitForOperationsToSettle(['requests.list', 'requests.listCategories', 'venueBookings.list']);
    await agenda.getByRole('link', { name: /Sunday production request/ }).waitFor();
    await retryGroupedSources.waitFor({ state: 'hidden' });
    await requestsRecovered.waitFor();
    if (!await workSchedule.evaluate(element => document.activeElement === element)) throw new Error('A successful focused retry did not take focus to the work schedule');
    const successfulReads = countOperations(operations.slice(exactRetryStart));
    if (Object.keys(successfulReads).sort().join() !== 'requests.list,requests.listCategories,venueBookings.list' || successfulReads['requests.list'] !== 1 || (successfulReads['requests.listCategories'] ?? 0) > 2 || (successfulReads['venueBookings.list'] ?? 0) > 2) throw new Error(`The successful retry exceeded one keyboard command or bounded source reads: ${JSON.stringify(successfulReads)}`);
    await page.screenshot({ path: 'output/playwright/work-retry-complete-phone.png' });
    await agenda.getByRole('link', { name: /Choir practice/ }).waitFor();
    results.push('Hidden failures stay out of Equipment. Three concurrent authorization outages collapse into one floating retry notice. A pending and failed keyboard retry preserves focus and healthy work; one successful grouped retry recovers all sources and focuses Work schedule.');

    await verifyDesktopToolbar();
    results.push('Desktop Work keeps scope on the left and date navigation, view picker and Filter on the right. Keyboard focus follows the same order.');
    await verifyWorkFilters();
    results.push('Work filters narrow All to matching work types, compose across request and venue groups, keep context across segments, and reset the current segment’s applicable filters.');
    for (const width of [320, 390]) await verifyPhoneFilters(width);
    await verifyPartialWorkLoading();
    await verifyShortLandscape();
    results.push('Phone Work display options keep scope, view and active filter cues visible, apply type and filter choices, keep Reset reachable, restore trigger focus on Done and Escape, and keep toolbar targets at least 44×44px.');

    for (const width of [820, 390, 320, 1440]) await verifyCollections(width);
    results.push('Work reaches all three collections from its sidebar by keyboard at 820px and 1440px and from the More sheet by touch at 320px and 390px. The List and Board controls, Archived filter, and contextual return work for a read-only member.');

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
