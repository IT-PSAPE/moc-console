// Exercise both relationship surfaces in independent Console sessions against a shared fixture.
async (initialPage) => {
  const origin = new URL(initialPage.url()).origin;
  if (!/^http:\/\/127\.0\.0\.1:\d+$/.test(origin)) throw new Error('Use an isolated loopback preview.');
  const workspaceId = 'link-workspace';
  const stamp = '2026-11-19T05:00:00.123456Z';
  const role = { id: 'link-editor', name: 'Editor', can_read: true, can_update: true, can_create: true, can_delete: true };
  const commonRequest = { status: 'not_started', category: 'video', categoryName: 'Video', createdAt: stamp, updatedAt: stamp, dueDate: null, requestedBy: 'Crew', who: '', what: '', when: '', where: '', why: '', how: '', flow: '' };
  const first = { ...commonRequest, id: 'link-first', title: 'First production request' };
  const second = { ...commonRequest, id: 'link-second', title: 'Second production request' };
  const booking = { id: 'link-booking', requestId: null, trackingCode: 'BKG-LINK', title: 'Camera kit', bookedBy: 'Crew', status: 'booked', checkedOutDate: stamp, expectedReturnAt: '2026-11-19T06:00:00Z', returnedDate: null, duration: '1 hour', items: [], createdAt: stamp, updatedAt: stamp };
  const empty = new Set(['requests.listArchived', 'requests.listAssignedIds', 'requests.listAssignees', 'users.all', 'users.requestAssignees', 'users.withRoles', 'users.memberTypes', 'equipment.list', 'checklists.list', 'venues.list', 'venues.listEvents', 'venueBookings.list', 'streams.list', 'streams.listZoomMeetings', 'streams.listProviderCreateAttempts', 'overview.scheduledMessages']);
  const writes = [];
  const missing = new Set();
  const pageErrors = [];
  let listUnavailable = false;

  async function open(userId, viewport, colorScheme, path) {
    const context = await initialPage.context().browser().newContext({ viewport, colorScheme, reducedMotion: 'reduce', hasTouch: viewport.width < 768 });
    const user = { id: userId, email: `${userId}@example.test`, name: 'Link', surname: 'Reviewer', emailVerified: true, image: null };
    const page = await context.newPage();
    await page.clock.setFixedTime(new Date(stamp));
    page.on('pageerror', error => pageErrors.push(error.message));
    await context.route('**/*', route => new URL(route.request().url()).origin === origin ? route.continue() : route.abort());
    await page.route('**/api/**', async route => {
      const urlPath = new URL(route.request().url()).pathname;
      if (urlPath === '/api/auth/get-session') return route.fulfill({ json: { session: { id: `${userId}-session`, userId, expiresAt: '2099-01-01T00:00:00Z' }, user } });
      const { operation, input } = route.request().postDataJSON() ?? {};
      const key = `${urlPath.split('/').pop()}.${operation}`;
      let json;
      if (key === 'workspaces.directory') json = { workspaces: [{ id: workspaceId, name: 'Media team', slug: 'media-team', description: null }], memberships: [{ workspaceId, userId, role }] };
      else if (key === 'users.getProfile') json = { ...user, avatarUrl: null, telegramChatId: null, currentDuty: null, statusMessage: null };
      else if (key === 'users.getPreferences') json = { defaultCalendarView: 'week' };
      else if (key === 'requests.listCategories') json = [{ id: 'video', key: 'video', name: 'Video', description: null, active: true }];
      else if (key === 'requests.getById') json = [first, second].find(request => request.id === input.id) ?? null;
      else if (key === 'requests.list') json = [first, second];
      else if (key === 'bookings.getById') json = input.id === booking.id ? booking : null;
      else if (key === 'bookings.list') {
        if (listUnavailable && userId === 'link-a') return route.fulfill({ status: 503, json: { error: { code: 'unavailable', message: 'Fixture list unavailable' } } });
        json = [booking];
      } else if (key === 'bookings.setRequest') {
        writes.push({ ...input, userId });
        if (input.expectedRequestId !== booking.requestId) {
          if (userId === 'link-a' && input.requestId === null) listUnavailable = true;
          return route.fulfill({ status: 409, json: { error: { code: 'stale_request_link', message: 'Fixture link conflict' } } });
        }
        booking.requestId = input.requestId;
        booking.updatedAt = `2026-11-19T05:00:0${writes.length}.123456Z`;
        json = null;
      } else if (key === 'discussion.listComments' || key === 'discussion.listActivity') json = { items: [], nextCursor: null };
      else if (key === 'dailyQuotes.getDaily') json = { quote: null, date: '2026-11-19', timezone: 'Africa/Johannesburg', overridden: false };
      else if (key === 'streams.getYouTubeConnection' || key === 'streams.getZoomConnection') json = null;
      else if (key === 'notification-settings.get') json = { workspaceId, timezone: 'Africa/Johannesburg', dateFormat: 'day-month-year-time' };
      else if (empty.has(key)) json = [];
      else {
        missing.add(key);
        return route.fulfill({ status: 404, json: { error: { code: 'fixture_missing', message: key } } });
      }
      return route.fulfill({ json });
    });
    await page.goto(origin + path);
    return { context, page };
  }

  async function choose(picker, page, label) {
    const option = page.getByRole('option', { name: label });
    if (await picker.evaluate(element => element instanceof HTMLInputElement)) {
      await picker.press('ArrowDown');
      const options = page.getByRole('option');
      await options.nth(1).waitFor();
      await picker.fill(label);
      await option.waitFor();
      await options.nth(1).waitFor({ state: 'hidden' });
      if (await options.count() !== 1) throw new Error('Record search did not narrow to the matching option');
    } else {
      await picker.click();
    }
    await option.click();
  }

  async function checkInViewport(locator) {
    await locator.scrollIntoViewIfNeeded();
    const inside = await locator.evaluate(element => {
      const bounds = element.getBoundingClientRect();
      return bounds.left >= 0 && bounds.right <= innerWidth && element.scrollWidth <= element.clientWidth + 1;
    });
    if (!inside) throw new Error('Request link feedback overflowed the viewport');
  }

  const a = await open('link-a', { width: 390, height: 844 }, 'dark', `/requests/${first.id}`);
  const b = await open('link-b', { width: 1440, height: 900 }, 'light', `/bookings/${booking.id}`);
  try {
    const related = a.page.getByLabel('Link existing work', { exact: true });
    const originRequest = b.page.getByLabel('Origin request', { exact: true });
    await Promise.all([related.waitFor(), originRequest.waitFor()]);
    await choose(related, a.page, 'Camera kit');
    await a.page.getByRole('link', { name: booking.title, exact: true }).waitFor();

    await choose(originRequest, b.page, 'Second production request');
    const conflict = b.page.getByRole('status').filter({ hasText: 'Request link changed' });
    await conflict.waitFor();
    const current = b.page.getByRole('link', { name: /First production request/ });
    await current.waitFor();
    await checkInViewport(conflict);
    await b.page.screenshot({ path: 'output/playwright/request-link-conflict-desktop.png' });
    if (await b.page.getByText('Fixture link conflict').count()) throw new Error('Raw conflict copy reached the user');

    const detach = b.page.getByRole('button', { name: /Unlink First production request/ });
    await detach.focus();
    await detach.press('Enter');
    await choose(originRequest, b.page, 'Second production request');
    await b.page.getByRole('link', { name: /Second production request/ }).waitFor();

    const staleDetach = a.page.getByRole('button', { name: `Unlink ${booking.title}`, exact: true });
    await staleDetach.tap();
    const failedRefresh = a.page.getByRole('alert').filter({ hasText: "Couldn't load request links" });
    await failedRefresh.waitFor();
    await checkInViewport(failedRefresh);
    if (!await staleDetach.isDisabled()) throw new Error('A stale link remained editable while refresh was unavailable');
    listUnavailable = false;
    const refresh = failedRefresh.getByRole('button', { name: 'Refresh links', exact: true });
    await refresh.focus();
    await refresh.press('Enter');
    await failedRefresh.waitFor({ state: 'hidden' });
    await staleDetach.waitFor({ state: 'hidden' });
    const review = a.page.getByRole('status').filter({ hasText: 'Request link changed' });
    await review.waitFor();
    await checkInViewport(review);
    await a.page.screenshot({ path: 'output/playwright/request-link-conflict-phone.png' });

    const changes = writes.map(({ userId, expectedRequestId, requestId }) => [userId, expectedRequestId, requestId]);
    const expected = [
      ['link-a', null, first.id], ['link-b', null, second.id], ['link-b', first.id, null],
      ['link-b', null, second.id], ['link-a', first.id, null],
    ];
    if (JSON.stringify(changes) !== JSON.stringify(expected) || booking.requestId !== second.id) throw new Error(`Unexpected link writes: ${JSON.stringify(changes)}`);
    if (pageErrors.length || missing.size) throw new Error(`Browser errors: ${pageErrors.join(', ')}. Missing fixtures: ${[...missing].join(', ')}`);
    return 'Both link surfaces preserve the newer association, display refreshed inline feedback, and allow a deliberate relink';
  } catch (error) {
    throw new Error(`${error.message}\n${JSON.stringify({ writes, pageErrors, missing: [...missing] })}`);
  } finally {
    await a.context.close();
    await b.context.close();
  }
}
