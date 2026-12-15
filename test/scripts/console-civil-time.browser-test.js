// Run against the isolated Console app. API fixtures record all successful editor writes.
async (initialPage) => {
  const origin = new URL(initialPage.url()).origin;
  if (!/^http:\/\/127\.0\.0\.1:\d+$/.test(origin)) throw new Error('Use an isolated loopback preview.');
  const context = await initialPage.context().browser().newContext({
    timezoneId: 'America/New_York', colorScheme: 'dark', viewport: { width: 390, height: 844 }, hasTouch: true,
  });
  const page = await context.newPage();
  const user = { id: 'civil-user', email: 'civil@example.test', name: 'Alex', surname: 'Reviewer', emailVerified: true, image: null };
  const role = { id: 'civil-admin', name: 'Admin', can_create: true, can_read: true, can_update: true, can_delete: true, can_manage_roles: true };
  const original = '2027-11-07T06:30:45.654321Z';
  const originalReturn = '2027-11-07T07:30:43.123456Z';
  const version = '2026-11-19T05:00:00.123456Z';
  const request = { id: 'civil-request', title: 'Stream the service', status: 'not_started', category: 'video', categoryName: 'Video', createdAt: version, updatedAt: version, dueDate: original, requestedBy: 'Crew', who: 'Team', what: 'Stream', when: 'Sunday', where: 'Hall', why: 'Remote viewers', how: 'Camera', flow: '' };
  const booking = { id: 'civil-booking', title: 'Camera kit', trackingCode: 'BKG-123456ABCDEF', status: 'booked', bookedBy: 'Crew', checkedOutDate: original, expectedReturnAt: originalReturn, returnedDate: null, duration: '1 hour', items: [], createdAt: version, updatedAt: version };
  const writes = [];
  const missing = new Set();
  const pageErrors = [];
  const empty = new Set(['requests.listArchived', 'requests.listAssignedIds', 'requests.listAssignees', 'users.all', 'users.requestAssignees', 'users.withRoles', 'users.memberTypes', 'equipment.list', 'checklists.list', 'venues.list', 'venues.listEvents', 'venueBookings.list', 'streams.list', 'streams.listZoomMeetings', 'streams.listProviderCreateAttempts', 'overview.scheduledMessages']);
  page.on('pageerror', error => pageErrors.push(error.message));
  await context.route('**/*', route => new URL(route.request().url()).origin === origin ? route.continue() : route.abort());
  await page.route('**/api/**', async route => {
    const path = new URL(route.request().url()).pathname;
    if (path === '/api/auth/get-session') return route.fulfill({ json: { session: { id: 'civil-session', userId: user.id, expiresAt: '2099-01-01T00:00:00Z' }, user } });
    if (path.startsWith('/api/notify/')) return route.fulfill({ json: { ok: true } });
    const { operation, input } = route.request().postDataJSON() ?? {};
    const key = `${path.split('/').pop()}.${operation}`;
    let json;
    if (key === 'workspaces.directory') json = { workspaces: [{ id: 'civil-workspace', name: 'Media team', slug: 'media-team', description: null }], memberships: [{ workspaceId: 'civil-workspace', userId: user.id, role }] };
    else if (key === 'users.getProfile') json = { ...user, avatarUrl: null, telegramChatId: null, currentDuty: null, statusMessage: null };
    else if (key === 'users.getPreferences') json = { defaultCalendarView: 'week' };
    else if (key === 'requests.listCategories') json = [{ id: 'video', key: 'video', name: 'Video', description: null, active: true }];
    else if (key === 'requests.getById') json = request;
    else if (key === 'requests.list') json = [request];
    else if (key === 'bookings.getById') json = booking;
    else if (key === 'bookings.list') json = [booking];
    else if (key === 'requests.save' || key === 'bookings.update') {
      const draft = input.request ?? input.booking;
      writes.push(draft);
      const record = key === 'requests.save' ? request : booking;
      Object.assign(record, draft, { updatedAt: `2026-11-19T05:00:0${writes.length}.123456Z` });
      json = record;
    }
    else if (key === 'discussion.listComments' || key === 'discussion.listActivity') json = { items: [], nextCursor: null };
    else if (key === 'dailyQuotes.getDaily') json = { quote: null, date: '2026-11-19', timezone: 'Africa/Johannesburg', overridden: false };
    else if (key === 'streams.getYouTubeConnection' || key === 'streams.getZoomConnection') json = null;
    else if (key === 'notification-settings.get') json = { workspaceId: 'civil-workspace', timezone: 'Africa/Johannesburg', dateFormat: 'day-month-year-time' };
    else if (empty.has(key)) json = [];
    else {
      missing.add(key);
      return route.fulfill({ status: 404, json: { error: { code: 'fixture_missing', message: key } } });
    }
    return route.fulfill({ json });
  });

  function equals(actual, expected, label) {
    if (actual !== expected) throw new Error(`${label}: expected ${expected}, got ${actual}`);
  }

  const save = page.getByRole('button', { name: 'Save', exact: true });
  const field = label => page.getByLabel(label, { exact: true });
  async function saveRecord() {
    await save.tap();
    await save.waitFor({ state: 'hidden' });
  }

  async function rejectGap(dateLabel, timeLabel) {
    const count = writes.length;
    const date = field(dateLabel);
    const time = field(timeLabel);
    await date.fill('2027-03-14');
    await time.fill('02:30');
    equals(await time.inputValue(), '02:30', 'Kept the typed wall-clock time');
    equals(await time.getAttribute('aria-invalid'), 'true', 'Exposed invalid time');
    await save.tap();
    await page.waitForFunction(label => document.activeElement?.getAttribute('aria-label') === label, timeLabel);
    await page.getByText('This date and time doesn’t exist in your time zone. Choose another time.', { exact: true }).first().waitFor();
    equals(writes.length, count, 'Blocked invalid save');
    equals(await date.inputValue(), '2027-03-14', 'Kept the valid date');
  }

  try {
    const corrected = '2027-03-14T07:30:00.000Z';
    await page.goto(origin + '/requests/civil-request');
    await field('Requested by').fill('New requester');
    await saveRecord();
    equals(writes.at(-1).dueDate, original, 'Unrelated Request edit keeps the original repeated-hour timestamp');
    await rejectGap('Due date', 'Due time');
    await page.getByRole('button', { name: 'Discard', exact: true }).tap();
    equals(await field('Due date').inputValue(), '2027-11-07', 'Discard restores the saved date');
    equals(await field('Due time').inputValue(), '01:30', 'Discard restores the saved time');
    await rejectGap('Due date', 'Due time');
    await field('Due time').fill('03:30');
    await saveRecord();
    equals(writes.at(-1).dueDate, corrected, 'Request correction saves the intended UTC instant');

    await page.goto(origin + '/bookings/civil-booking');
    await field('Booked by').fill('New contact');
    await saveRecord();
    equals(writes.at(-1).checkedOutDate, original, 'Unrelated Booking edit keeps the original repeated-hour timestamp');
    equals(writes.at(-1).expectedReturnAt, originalReturn, 'Unrelated Booking edit keeps return microseconds');
    await rejectGap('Planned checkout date', 'Planned checkout time');
    await field('Planned checkout time').fill('03:30');
    await saveRecord();
    equals(writes.at(-1).checkedOutDate, corrected, 'Booking correction saves the intended UTC instant');
    equals(writes.at(-1).expectedReturnAt, originalReturn, 'Checkout correction keeps the untouched return timestamp');
    await rejectGap('Expected return date', 'Expected return time');
    await field('Expected return time').fill('04:30');
    await saveRecord();
    equals(writes.at(-1).expectedReturnAt, '2027-03-14T08:30:00.000Z', 'Return correction saves the intended UTC instant');
    await rejectGap('Returned date', 'Returned time');
    await field('Returned time').fill('05:30');
    await saveRecord();
    equals(writes.at(-1).returnedDate, '2027-03-14T09:30:00.000Z', 'Optional returned date also validates');
    await field('Returned date').fill('');
    await field('Returned time').fill('');
    await saveRecord();
    equals(writes.at(-1).returnedDate, null, 'Clearing both parts clears the optional returned instant');

    if (pageErrors.length || missing.size) throw new Error(JSON.stringify({ pageErrors, missing: [...missing] }));
    return { writes: writes.length, pageErrors, missing: [...missing] };
  } catch (error) {
    const detail = { url: page.url(), pageErrors, missing: [...missing], writes: writes.length };
    throw new Error(`${error.message}\n${JSON.stringify(detail)}`);
  } finally {
    await context.close();
  }
}
