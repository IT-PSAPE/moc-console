// Production Console callback flow; all API responses are isolated fixtures.
// Backend attempt ownership, revocation ordering and retirement use real PG18 tests.
async (page) => {
  const origin = new URL(page.url()).origin;
  if (!/^http:\/\/127\.0\.0\.1:\d+$/.test(origin)) throw new Error('Use a loopback preview.');
  const alice = { id: 'oauth-alice', email: 'alice@example.test', name: 'Alice', surname: 'Reviewer', emailVerified: true, image: null };
  const bob = { ...alice, id: 'oauth-bob', email: 'bob@example.test', name: 'Bob' };
  const workspaces = [{ id: 'oauth-a', name: 'Origin workspace', slug: 'origin', description: null }, { id: 'oauth-b', name: 'Other workspace', slug: 'other', description: null }];
  const role = { id: 'oauth-admin', name: 'Admin', can_create: true, can_read: true, can_update: true, can_delete: true, can_manage_roles: true };
  const connections = { youtube: new Map(), zoom: new Map() };
  const exchanges = [];
  const missing = new Set();
  const errors = [];
  let user = alice;
  let sessionId = 'alice-session';
  let leaseBusy = false;
  const leaseMessage = 'Disconnect is still finishing. Try connecting again shortly.';
  const empty = new Set(['requests.list','requests.listArchived','requests.listAssignedIds', 'requests.listAssignees','venues.list','venues.listEvents','venueBookings.list','equipment.list','bookings.list','checklists.list','streams.list','streams.listZoomMeetings','overview.scheduledMessages','users.all','users.requestAssignees','users.withRoles','users.invitations','users.memberTypes','broadcasts.list','telegram.listGroups','notification-settings.templates','notification-settings.telegramGroups','requests.listCategories']);
  function recordError(error) { errors.push(error.message); }
  page.on('pageerror', recordError);
  await page.route('https://accounts.google.com/**', route => { missing.add('unexpected Google provider navigation'); return route.abort(); });
  await page.route('https://zoom.us/oauth/**', route => { missing.add('unexpected Zoom provider navigation'); return route.abort(); });
  await page.unroute('**/api/**');
  await page.route('**/api/**', async route => {
    const request = route.request();
    const path = new URL(request.url()).pathname;
    if (path === '/api/auth/get-session') return route.fulfill({ json: { session: { id: sessionId, userId: user.id, expiresAt: '2099-01-01T00:00:00Z' }, user } });
    const provider = path.includes('/youtube/') ? 'youtube' : 'zoom';
    if (path.endsWith('/oauth/exchange')) {
      const body = request.postDataJSON();
      exchanges.push({ provider, ...body });
      if (leaseBusy) return route.fulfill({ status: 409, json: { code: 'stale_connection', error: leaseMessage } });
      const connection = provider === 'youtube'
        ? { id: 'youtube-connection', workspaceId: body.workspaceId, generation: 'matching-generation', channelId: 'pinned-channel', channelTitle: 'Pinned YouTube channel', connectedBy: alice.id, createdAt: '2026-11-18T00:00:00Z', tokenExpiresAt: '2099-01-01T00:00:00Z', status: 'active', presets: null }
        : { id: 'zoom-connection', workspaceId: body.workspaceId, generation: 'matching-generation', zoomUserId: 'pinned-zoom', email: 'zoom@example.test', displayName: 'Pinned Zoom account', connectedBy: alice.id, createdAt: '2026-11-18T00:00:00Z', status: 'active' };
      connections[provider].set(body.workspaceId, connection);
      return route.fulfill({ json: { generation: 'matching-generation' } });
    }
    if (path === '/api/zoom/v2/users/me/meetings') return route.fulfill({ json: { meetings: [] } });
    if (!path.startsWith('/api/platform/')) { missing.add(path); return route.fulfill({ status: 404, json: { error: { code: 'fixture_missing', message: path } } }); }
    const { operation } = request.postDataJSON();
    const key = `${path.split('/').pop()}.${operation}`;
    const workspaceId = request.headers()['x-moc-workspace'];
    let json;
    if (key === 'users.getProfile') json = { ...user, avatarUrl: null, telegramChatId: null, currentDuty: null, statusMessage: null };
    else if (key === 'users.getPreferences') json = { defaultCalendarView: 'week', overviewItemKinds: ['request'] };
    else if (key === 'workspaces.directory') json = { workspaces, memberships: workspaces.map(workspace => ({ workspaceId: workspace.id, userId: user.id, role })) };
    else if (key === 'streams.getYouTubeConnection') json = connections.youtube.get(workspaceId) ?? null;
    else if (key === 'streams.getZoomConnection') json = connections.zoom.get(workspaceId) ?? null;
    else if (key === 'streams.upsertZoomMeetings') json = null;
    else if (key === 'users.availableRoles') json = [role];
    else if (key === 'users.checklistAssignees') json = {};
    else if (key === 'notification-settings.get') json = { workspaceId, timezone: 'Africa/Johannesburg', dateFormat: 'day-month-year-time', autoArchiveCompletedRequestsDays: 7, autoArchiveReturnedBookingsDays: 7 };
    else if (key === 'notification-settings.destinationReviews') json = { items: [], nextCursor: null };
    else if (key === 'dailyQuotes.getDaily') json = { quote: null, date: '2026-11-19', timezone: 'Africa/Johannesburg', overridden: false };
    else if (empty.has(key)) json = [];
    else { missing.add(key); return route.fulfill({ status: 500, json: { error: { code: 'fixture_missing', message: key } } }); }
    return route.fulfill({ json });
  });
  async function prepare(provider, mismatch) {
    user = mismatch === 'actor' ? bob : alice;
    sessionId = mismatch === 'session' ? 'new-alice-session' : 'alice-session';
    leaseBusy = mismatch === 'lease';
    connections.youtube.clear(); connections.zoom.clear(); exchanges.length = 0;
    await page.goto(`${origin}/privacy`);
    await page.evaluate(({ provider, mismatch }) => {
      sessionStorage.clear();
      localStorage.setItem('currentWorkspaceId', 'oauth-b');
      for (const name of ['youtube', 'zoom']) sessionStorage.setItem(`moc_oauth_attempt_${name}`, JSON.stringify({
        state: `${name}.server-state`, generation: 'matching-generation', workspaceId: 'oauth-a', userId: 'oauth-alice', sessionId: 'alice-session', redirectUri: `${location.origin}/account/settings`,
      }));
      document.documentElement.dataset.fixture = `${provider}:${mismatch ?? 'same-session'}`;
    }, { provider, mismatch });
    await page.goto(`${origin}/account/settings?code=provider-code&state=${provider}.server-state${provider === 'youtube' ? '&scope=youtube' : ''}`);
    await page.getByRole('heading', { name: 'Settings', exact: true }).waitFor();
  }
  async function openAccount() {
    const account = page.getByRole('button', { name: /^Account menu for/ });
    await account.click();
    if ((page.viewportSize()?.width ?? 1440) < 768) {
      const dialog = page.getByRole('dialog', { name: 'Workspace and account', exact: true });
      await dialog.waitFor();
      await dialog.evaluate(async element => {
        await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
        await Promise.all(element.getAnimations({ subtree: true }).map(animation => animation.finished.catch(() => undefined)));
      });
    }
  }
  async function selectWorkspace(name, workspaceId, phone) {
    const target = phone
      ? page.getByRole('dialog', { name: 'Workspace and account', exact: true }).locator(`[data-workspace-id="${workspaceId}"]`)
      : page.getByRole('menuitem', { name, exact: true });
    await target.click();
  }
  async function dismissNoticeByKeyboard(notice) {
    const dismiss = notice.getByRole('button', { name: 'Dismiss', exact: true });
    await dismiss.focus();
    await dismiss.press('Enter');
    await notice.waitFor({ state: 'detached' });
  }
  async function openSettings(phone) {
    const target = phone
      ? page.getByRole('dialog', { name: 'Workspace and account', exact: true }).getByRole('link', { name: 'Settings', exact: true })
      : page.getByRole('menuitem', { name: 'Settings', exact: true });
    if (phone) {
      await page.getByRole('region', { name: 'Notifications', exact: true }).getByRole('dialog').filter({ hasText: 'Now viewing Origin workspace.' }).getByText('Now viewing Origin workspace.', { exact: true }).waitFor();
      const hit = await target.evaluate(element => {
        const bounds = element.getBoundingClientRect();
        const point = document.elementFromPoint(bounds.x + bounds.width / 2, bounds.y + bounds.height / 2);
        return { bounds: { x: bounds.x, y: bounds.y, width: bounds.width, height: bounds.height }, targetIsLink: point === element || element.contains(point), obstruction: point?.outerHTML.slice(0, 180) ?? null };
      });
      if (!hit.targetIsLink) throw new Error(`Settings link is blocked by an overlay: ${JSON.stringify(hit)}`);
    }
    await target.click();
  }
  try {
    for (const phone of [false, true]) {
      await page.setViewportSize(phone ? { width: 390, height: 844 } : { width: 1440, height: 1000 });
      for (const provider of ['youtube', 'zoom']) {
        await prepare(provider);
        const notices = page.getByRole('region', { name: 'Notifications' });
        await notices.getByText('Connected for the workspace where you started authorization.', { exact: true }).waitFor();
        const connectedNotice = notices.getByRole('dialog').filter({ hasText: 'Connected for the workspace where you started authorization.' });
        await dismissNoticeByKeyboard(connectedNotice);
        if (exchanges.length !== 1 || exchanges[0].provider !== provider || exchanges[0].workspaceId !== 'oauth-a') throw new Error('Callback exchanged against the visible or unrelated provider scope');
        const other = provider === 'youtube' ? 'zoom' : 'youtube';
        if (!(await page.evaluate(name => sessionStorage.getItem(`moc_oauth_attempt_${name}`), other))) throw new Error('The unrelated pending provider attempt was consumed');
        const label = provider === 'youtube' ? 'Pinned YouTube channel' : 'Pinned Zoom account';
        if (await page.getByText(label, { exact: true }).count()) throw new Error('Origin connection was published into the other workspace');
        await page.getByRole('button', { name: 'Connect', exact: true }).nth(provider === 'youtube' ? 0 : 1).scrollIntoViewIfNeeded();
        await page.screenshot({ path: `output/playwright/oauth-pinned-${provider}-${phone ? 'phone' : 'desktop'}.png`, animations: 'disabled' });
        await openAccount();
        await selectWorkspace('Origin workspace', 'oauth-a', phone);
        await page.waitForURL(`${origin}/overview`);
        const notifications = page.getByRole('region', { name: 'Notifications', exact: true });
        const workspaceNotice = notifications.getByRole('dialog').filter({ hasText: 'Now viewing Origin workspace.' });
        await workspaceNotice.getByText('Now viewing Origin workspace.', { exact: true }).waitFor();
        await openAccount();
        await openSettings(phone);
        await page.getByRole('heading', { name: 'Settings', exact: true }).waitFor();
        await page.getByText(label, { exact: true }).waitFor();
      }
    }
    for (const provider of ['youtube', 'zoom']) for (const mismatch of ['actor', 'session']) {
      await prepare(provider, mismatch);
      await page.getByRole('region', { name: 'Notifications' }).getByText('Your sign-in or connection request changed. Please connect again.', { exact: true }).waitFor();
      if (exchanges.length) throw new Error('Changed actor/session redeemed the previous account grant');
    }
    for (const provider of ['youtube', 'zoom']) {
      await prepare(provider, 'lease');
      await page.getByRole('region', { name: 'Notifications' }).getByText(leaseMessage, { exact: true }).waitFor();
      if (connections[provider].size) throw new Error('A pending remote revoke was shown as a healthy connection');
      const retryControls = page.getByRole('button', { name: 'Connect', exact: true });
      await retryControls.nth(1).waitFor();
      if (await retryControls.count() !== 2) throw new Error('Pending revocation did not preserve connect controls');
      for (const button of await retryControls.all()) if (!(await button.isEnabled())) throw new Error('Connection retry remained disabled after the lease error');
      await retryControls.nth(provider === 'youtube' ? 0 : 1).scrollIntoViewIfNeeded();
      await page.screenshot({ path: `output/playwright/oauth-lease-${provider}-phone.png`, animations: 'disabled' });
    }
  } finally { page.off('pageerror', recordError); }
  if (missing.size || errors.length) throw new Error(`Fixture failures: ${[...missing, ...errors].join('; ')}`);
  return { passed: ['YouTube and Zoom callbacks stay pinned to origin workspace on desktop and phone', 'abandoned other-provider attempt is preserved', 'target workspace becomes connected after ordinary workspace selection', 'changed initiating actor or exact session stops with visible error', 'revocation lease errors stay disconnected with enabled retry controls'], missing: [...missing] };
}
