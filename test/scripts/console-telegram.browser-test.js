// Exercise Telegram destinations against a compiled loopback Console.
async (page) => {
  const origin = new URL(page.url()).origin;
  if (!/^http:\/\/127\.0\.0\.1:\d+$/.test(origin)) throw new Error('Use an isolated loopback preview.');
  const user = { id: 'telegram-operator', email: 'operator@example.test', name: 'Robin', surname: 'Operator', emailVerified: true, image: null, avatarUrl: null, telegramChatId: null, currentDuty: null, statusMessage: null };
  const role = { id: 'telegram-manager', name: 'Manager', can_create: true, can_read: true, can_update: true, can_delete: true, can_manage_roles: true };
  const workspaces = [{ id: 'telegram-a', name: 'Production team', slug: 'production', description: null }, { id: 'telegram-b', name: 'Events team', slug: 'events', description: null }];
  const group = { chatId: '-1001234567', title: 'Current team', type: 'supergroup', isForum: true, active: true, addedAt: '2026-11-01T00:00:00Z', removedAt: null, topics: [{ threadId: 42, name: 'Requests', closed: false }] };
  const member = { ...user, id: 'telegram-member', name: 'Jordan', surname: 'Member', telegramChatId: '12345678', role, memberTypeId: 'member', workspaceIds: [workspaces[0].id] };
  const missing = new Set();
  const errors = [];
  const connectionReads = [];
  const targetReads = [];
  const empty = new Set(['requests.list', 'requests.listArchived', 'requests.listAssignedIds', 'requests.listAssignees', 'equipment.list', 'bookings.list', 'checklists.list', 'venues.list', 'venues.listEvents', 'venueBookings.list', 'streams.list', 'streams.listZoomMeetings', 'streams.listProviderCreateAttempts', 'overview.scheduledMessages', 'users.all', 'users.requestAssignees', 'users.invitations', 'users.memberTypes', 'broadcasts.list', 'telegram.listGroups', 'notification-settings.templates', 'requests.listCategories']);
  function recordError(error) { errors.push(error.message); }
  page.on('pageerror', recordError);
  await page.unroute('**/api/**');
  await page.route('**/api/**', async route => {
    const request = route.request();
    const path = new URL(request.url()).pathname;
    if (path === '/api/auth/get-session') return route.fulfill({ json: { session: { id: 'telegram-session', userId: user.id, expiresAt: '2099-01-01T00:00:00Z' }, user } });
    const { operation, input } = request.postDataJSON() ?? {};
    const key = path.startsWith('/api/platform/') ? `${path.split('/').pop()}.${operation}` : path;
    const workspaceId = request.headers()['x-moc-workspace'];
    let json;
    if (key === 'users.getProfile') json = user;
    else if (key === 'users.getPreferences') json = { defaultCalendarView: 'week', overviewItemKinds: ['request'] };
    else if (key === 'workspaces.directory') json = { workspaces, memberships: workspaces.map(workspace => ({ workspaceId: workspace.id, userId: user.id, role })) };
    else if (key === 'users.availableRoles') json = [role];
    else if (key === 'users.withRoles') json = workspaceId === workspaces[0].id ? [member] : [];
    else if (key === 'users.checklistAssignees') json = { members: [], items: {} };
    else if (key === 'telegram.scheduled.snapshot') json = { workspaceTimezone: 'UTC', schedules: [], occurrences: [], groups: [], memberTypes: [], members: [] };
    else if (key === 'notification-settings.telegramGroups') json = workspaceId === workspaces[0].id ? [{ ...group, workspaceId }] : [];
    else if (key === 'notification-settings.routesForTarget' || key === 'notification-settings.routesForUser') { targetReads.push({ key, workspaceId, input }); json = []; }
    else if (key === 'notification-settings.get') json = { workspaceId, timezone: 'UTC', dateFormat: 'day-month-year-time', autoArchiveCompletedRequestsDays: 7, autoArchiveReturnedBookingsDays: 14 };
    else if (key === 'streams.getYouTubeConnection' || key === 'streams.getZoomConnection') { connectionReads.push({ workspaceId, key }); json = null; }
    else if (key === 'dailyQuotes.getDaily') json = { quote: null, date: '2026-11-19', timezone: 'UTC', overridden: false };
    else if (empty.has(key)) json = [];
    else { missing.add(key); return route.fulfill({ status: 500, json: { error: { code: 'fixture_missing', message: key } } }); }
    return route.fulfill({ json });
  });
  async function visitOrigin() {
    await page.goto(`${origin}/privacy`);
    await page.evaluate(id => localStorage.setItem('currentWorkspaceId', id), workspaces[0].id);
    await page.goto(`${origin}/telegram`);
    await page.getByRole('heading', { name: 'Telegram', exact: true }).waitFor();
  }
  async function switchWorkspace(name, phone) {
    const account = page.getByRole('button', { name: /^Account menu for/ });
    await account.click();
    const workspace = workspaces.find(item => item.name === name);
    if (!workspace) throw new Error(`Unknown test workspace ${name}`);
    const target = phone
      ? page.getByRole('dialog', { name: 'Workspace and account', exact: true }).locator(`[data-workspace-id="${workspace.id}"]`)
      : page.getByRole('menuitem', { name, exact: true });
    await target.click();
  }
  async function openSettings(phone) {
    await page.getByRole('button', { name: /^Account menu for/ }).click();
    const target = phone
      ? page.getByRole('dialog', { name: 'Workspace and account', exact: true }).getByRole('link', { name: 'Settings', exact: true })
      : page.getByRole('menuitem', { name: 'Settings', exact: true });
    await target.click();
    await page.getByRole('heading', { name: 'Settings', exact: true }).waitFor();
  }
  async function openTelegram() {
    const link = page.getByRole('link', { name: 'Telegram', exact: true });
    if (!await link.isVisible()) await page.getByRole('button', { name: 'Communications', exact: true }).click();
    await link.click();
    await page.getByRole('heading', { name: 'Telegram', exact: true }).waitFor();
  }
  async function verifySettingsConnections(workspace, phone) {
    const operations = ['getYouTubeConnection', 'getZoomConnection'];
    const responses = operations.map(operation => page.waitForResponse(response => {
      const request = response.request();
      return new URL(request.url()).pathname.endsWith('/api/platform/streams')
        && request.headers()['x-moc-workspace'] === workspace.id && request.postDataJSON()?.operation === operation;
    }));
    await Promise.all([openSettings(phone), ...responses]);
  }
  function assertReviewAbsent() {
    return page.getByText('Notifications needing a destination', { exact: true }).waitFor({ state: 'hidden' });
  }
  async function openConnection(label, destination) {
    await page.getByRole('button', { name: `Connect events to ${label}`, exact: true }).click();
    const modal = page.getByRole('dialog', { name: 'Connect events', exact: true });
    await modal.getByText(destination, { exact: true }).waitFor();
    await modal.getByRole('button', { name: 'Done', exact: true }).click();
    await modal.waitFor({ state: 'hidden' });
  }
  try {
    for (const width of [1440, 390]) {
      await page.setViewportSize({ width, height: 900 });
      await visitOrigin();
      await page.getByText(group.title, { exact: true }).waitFor();
      await page.getByText('Individual members', { exact: true }).waitFor();
      await page.getByText('Jordan Member', { exact: true }).waitFor();
      await assertReviewAbsent();
      await openConnection('Requests', 'Current team › Requests');
      await openConnection('Jordan Member', 'Jordan Member · Telegram DM');
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1);
      if (overflow) throw new Error(`Telegram page overflows at ${width}px.`);
      await page.screenshot({ path: `output/playwright/telegram-destinations-${width}.png`, animations: 'disabled' });
    }
    if (targetReads.length !== 4 || targetReads.some(({ key, workspaceId, input }) => workspaceId !== workspaces[0].id
      || (key === 'notification-settings.routesForTarget' ? input.groupChatId !== group.chatId || input.threadId !== 42 : input.userId !== member.id))) {
      throw new Error('The group topic or member opened the wrong notification destination.');
    }

    await page.setViewportSize({ width: 1440, height: 900 });
    await visitOrigin();
    await page.getByText(group.title, { exact: true }).waitFor();
    await switchWorkspace(workspaces[1].name, false);
    await verifySettingsConnections(workspaces[1], false);
    await openTelegram();
    await page.getByText('No groups yet', { exact: true }).waitFor();
    await page.getByText('No linked members found.', { exact: true }).waitFor();
    await assertReviewAbsent();
    await switchWorkspace(workspaces[0].name, false);
    await verifySettingsConnections(workspaces[0], false);
    await openTelegram();
    await page.getByText(group.title, { exact: true }).waitFor();
    await assertReviewAbsent();
  } finally {
    page.off('pageerror', recordError);
  }
  if (missing.size || errors.length) throw new Error(`Fixture failures: ${[...missing, ...errors].join('; ')}`);
  return { passed: ['Telegram shows groups and members without requesting destination reviews on desktop and phone', 'Topic and member routing open the correct destinations', 'Settings still loads each workspace’s connections on demand'], targetReads, connectionReads };
}
