// Run against the isolated production Console preview with Playwright CLI.
// All API traffic is intercepted; unexpected operations fail without live writes.
async (page) => {
  const origin = new URL(page.url()).origin;
  if (!/^http:\/\/127\.0\.0\.1:\d+$/.test(origin)) throw new Error('Use an isolated loopback preview.');
  const user = { id: 'date-user', email: 'dates@example.test', name: 'Date', surname: 'Reviewer', emailVerified: true, image: null };
  const role = { id: 'date-reader', name: 'Reader', can_create: false, can_read: true, can_update: false, can_delete: false, can_manage_roles: false };
  const missing = new Set();
  const pageErrors = [];
  let requests = [];
  const empty = new Set(['requests.listArchived', 'requests.listAssignedIds', 'requests.listAssignees', 'checklists.list', 'bookings.list', 'equipment.list', 'venues.list', 'venues.listEvents', 'venueBookings.list', 'streams.list', 'streams.listZoomMeetings', 'overview.scheduledMessages', 'users.all', 'users.requestAssignees', 'users.withRoles', 'users.invitations', 'users.memberTypes', 'broadcasts.list', 'telegram.listGroups', 'notification-settings.templates', 'notification-settings.telegramGroups']);
  function recordError(error) { pageErrors.push(error.message); }
  page.on('pageerror', recordError);
  await page.unroute('**/api/**');
  await page.route('**/api/**', async route => {
    const path = new URL(route.request().url()).pathname;
    if (path === '/api/auth/get-session') return route.fulfill({ json: { session: { id: 'date-session', userId: user.id, expiresAt: '2099-01-01T00:00:00Z' }, user } });
    if (!path.startsWith('/api/platform/')) { missing.add(path); return route.fulfill({ status: 404, json: { error: { code: 'fixture_missing', message: path } } }); }
    const { operation } = route.request().postDataJSON();
    const key = `${path.split('/').pop()}.${operation}`;
    let json;
    if (key === 'users.getProfile') json = { ...user, avatarUrl: null, telegramChatId: null, currentDuty: null, statusMessage: null };
    else if (key === 'users.getPreferences') json = { defaultCalendarView: 'week', overviewItemKinds: ['request'] };
    else if (key === 'workspaces.directory') json = { workspaces: [{ id: 'date-workspace', name: 'Date checks', slug: 'date-checks', description: null }], memberships: [{ workspaceId: 'date-workspace', userId: user.id, role }] };
    else if (key === 'dailyQuotes.getDaily') json = { quote: null, date: '2026-11-18', timezone: 'Africa/Johannesburg', overridden: false };
    else if (key === 'requests.list') json = requests;
    else if (key === 'requests.listCategories') json = [{ id: 'video', key: 'video', name: 'Video', description: null, active: true }];
    else if (key === 'notification-settings.get') json = { workspaceId: 'date-workspace', timezone: 'Africa/Johannesburg', dateFormat: 'day-month-year-time', autoArchiveCompletedRequestsDays: 7, autoArchiveReturnedBookingsDays: 7 };
    else if (key === 'notification-settings.destinationReviews') json = { items: [], nextCursor: null };
    else if (key === 'streams.getYouTubeConnection' || key === 'streams.getZoomConnection') json = null;
    else if (empty.has(key)) json = [];
    else { missing.add(key); return route.fulfill({ status: 500, json: { error: { code: 'fixture_missing', message: key } } }); }
    return route.fulfill({ json });
  });

  const timeZones = ['UTC', 'Africa/Johannesburg', 'America/New_York'];
  const titles = ['Previous local day', 'Selected day early', 'Selected day late', 'Next local midnight'];
  const emulation = await page.context().newCDPSession(page);
  async function expectRequests(expected) {
    for (const title of titles) {
      await page.getByText(title, { exact: true }).waitFor({ state: expected.includes(title) ? 'visible' : 'hidden' });
    }
  }
  async function setRange(start, end) {
    await page.getByRole('button', { name: 'Filter requests', exact: true }).click();
    await page.getByLabel('Request timeline start date', { exact: true }).fill(start);
    await page.getByLabel('Request timeline end date', { exact: true }).fill(end);
    await page.getByRole('button', { name: 'Done', exact: true }).click();
  }
  try {
    for (const timeZone of timeZones) {
      await emulation.send('Emulation.setTimezoneOverride', { timezoneId: timeZone });
      const dates = await page.evaluate(() => [
        new Date(2026, 10, 17, 23, 59, 59, 999).toISOString(),
        new Date(2026, 10, 18, 0, 1).toISOString(),
        new Date(2026, 10, 18, 23, 59, 59, 999).toISOString(),
        new Date(2026, 10, 19).toISOString(),
      ]);
      requests = titles.map((title, index) => ({ id: `date-${index}`, title, status: 'not_started', category: 'video', categoryName: 'Video', createdAt: '2026-11-01T12:00:00Z', updatedAt: '2026-11-01T12:00:00Z', dueDate: dates[index], requestedBy: 'Date reviewer', who: 'Media team', what: 'Calendar boundary check', when: '', where: '', why: '', how: '', flow: '' }));
      await page.setViewportSize(timeZone === 'Africa/Johannesburg' ? { width: 320, height: 844 } : { width: 1440, height: 1000 });
      await page.goto(`${origin}/requests?view=list&workView=all`);
      await page.getByRole('heading', { name: 'Requests', exact: true }).waitFor();
      await expectRequests(titles);
      await setRange('', '2026-11-18');
      await expectRequests(titles.slice(0, 3));
      await setRange('2026-11-18', '');
      await expectRequests(titles.slice(1));
      await setRange('2026-11-18', '2026-11-18');
      await expectRequests(titles.slice(1, 3));
      await page.screenshot({ path: `output/playwright/date-filter-${timeZone.replaceAll('/', '-')}.png` });
      await setRange('', '');
      await expectRequests(titles);
    }
  } finally {
    await emulation.send('Emulation.setTimezoneOverride', { timezoneId: '' });
    await emulation.detach();
    page.off('pageerror', recordError);
  }
  if (pageErrors.length) throw new Error(`Browser exceptions: ${pageErrors.join('; ')}`);
  if (missing.size) throw new Error(`Missing fixtures: ${[...missing].join(', ')}`);
  return { passed: ['populated Requests inclusive end date', 'inclusive local start date', 'same-day range and clearing', 'UTC, positive, and negative browser timezones', '320px filter controls'], missing: [...missing] };
}
