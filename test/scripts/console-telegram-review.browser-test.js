// Production Telegram recovery. All APIs are isolated fixtures; no live delivery occurs.
async (page) => {
  const origin = new URL(page.url()).origin;
  if (!/^http:\/\/127\.0\.0\.1:\d+$/.test(origin)) throw new Error('Use an isolated loopback preview.');
  const user = { id: 'review-operator', email: 'operator@example.test', name: 'Robin', surname: 'Operator', emailVerified: true, image: null, avatarUrl: null, telegramChatId: null, currentDuty: null, statusMessage: null };
  const role = { id: 'review-manager', name: 'Manager', can_create: true, can_read: true, can_update: true, can_delete: true, can_manage_roles: true };
  const workspaces = [{ id: 'review-a', name: 'Review origin', slug: 'origin', description: null }, { id: 'review-b', name: 'Review other', slug: 'other', description: null }];
  const group = { chatId: '-1001234567', title: 'Current team', type: 'supergroup', isForum: true, active: true, workspaceId: 'review-a', addedAt: '2026-11-01T00:00:00Z', removedAt: null, topics: [] };
  const first = { id: 'legacy-job', eventType: 'stream.created', entityType: 'stream', entityId: 'stream-a', title: 'Legacy stream for review', groupChatId: '-1001111111', threadId: null, destinationLabel: 'Original destination', reason: 'Original destination could not be verified.', createdAt: '2026-11-01T00:00:00Z', attemptCount: 4, canResume: true, blockedReason: null, alreadySent: false };
  const blocked = { ...first, id: 'legacy-blocked', title: 'Removed entity notification', canResume: false, blockedReason: 'The original item no longer exists.' };
  const other = { ...first, id: 'other-job', title: 'Other workspace notification', entityId: 'stream-b' };
  const missing = new Set();
  const errors = [];
  const writes = [];
  const reads = [];
  const connectionReads = [];
  const resumed = new Set();
  let listFailure = true;
  let pageFailure = true;
  let resumeFailure = true;
  let manager = true;
  let holdResume = false;
  let emptyReview = false;
  let releaseResume;
  let resumeStarted;
  const empty = new Set(['requests.list','requests.listArchived','requests.listAssignedIds', 'requests.listAssignees','equipment.list','bookings.list','checklists.list','venues.list','venues.listEvents','venueBookings.list','streams.list','streams.listZoomMeetings','overview.scheduledMessages','users.all','users.requestAssignees','users.withRoles','users.invitations','users.memberTypes','broadcasts.list','telegram.listGroups','notification-settings.templates','requests.listCategories']);
  function recordError(error) { errors.push(error.message); }
  function fail(route, message) { return route.fulfill({ status: 503, json: { error: { code: 'temporary_failure', message } } }); }
  page.on('pageerror', recordError);
  await page.unroute('**/api/**');
  await page.route('**/api/**', async route => {
    const request = route.request();
    const path = new URL(request.url()).pathname;
    if (path === '/api/auth/get-session') return route.fulfill({ json: { session: { id: 'review-session', userId: user.id, expiresAt: '2099-01-01T00:00:00Z' }, user } });
    if (!path.startsWith('/api/platform/')) { missing.add(path); return route.fulfill({ status: 404, json: { error: { code: 'fixture_missing', message: path } } }); }
    const { operation, input } = request.postDataJSON();
    const key = `${path.split('/').pop()}.${operation}`;
    const workspaceId = request.headers()['x-moc-workspace'];
    let json;
    if (key === 'users.getProfile') json = user;
    else if (key === 'users.getPreferences') json = { defaultCalendarView: 'week', overviewItemKinds: ['request'] };
    else if (key === 'workspaces.directory') json = { workspaces, memberships: workspaces.map(workspace => ({ workspaceId: workspace.id, userId: user.id, role: { ...role, can_manage_roles: manager } })) };
    else if (key === 'users.availableRoles') json = [role];
    else if (key === 'users.checklistAssignees') json = {};
    else if (key === 'telegram.scheduled.snapshot') json = { workspaceTimezone: 'UTC', schedules: [], occurrences: [], groups: [], memberTypes: [], members: [] };
    else if (key === 'notification-settings.telegramGroups') json = [{ ...group, workspaceId }];
    else if (key === 'notification-settings.destinationReviews') {
      reads.push({ workspaceId, cursor: input?.cursor });
      if (!manager) return route.fulfill({ status: 403, json: { error: { code: 'forbidden', message: 'Administrator access is required.' } } });
      if (emptyReview) json = { items: [], nextCursor: null };
      else if (workspaceId === 'review-b') json = { items: [other], nextCursor: null };
      else if (listFailure) { listFailure = false; return fail(route, 'Paused notifications are temporarily unavailable.'); }
      else if (input?.cursor === 'older-page') {
        if (pageFailure) { pageFailure = false; return fail(route, 'Older notifications are temporarily unavailable.'); }
        json = { items: [blocked], nextCursor: null };
      } else json = resumed.has(first.id) ? { items: [blocked], nextCursor: null } : { items: [first], nextCursor: 'older-page' };
    } else if (key === 'notification-settings.resumeDestinationReview') {
      writes.push({ workspaceId, ...input });
      resumeStarted?.();
      if (holdResume) await new Promise(resolve => { releaseResume = resolve; });
      if (resumeFailure) { resumeFailure = false; return fail(route, 'Delivery could not be resumed. Try again.'); }
      resumed.add(input.deliveryId);
      json = { id: input.deliveryId, status: 'pending' };
    } else if (key === 'notification-settings.get') json = { workspaceId, timezone: 'UTC', dateFormat: 'day-month-year-time', autoArchiveCompletedRequestsDays: 7, autoArchiveReturnedBookingsDays: 7 };
    else if (key === 'streams.getYouTubeConnection' || key === 'streams.getZoomConnection') { connectionReads.push({ workspaceId, key }); json = null; }
    else if (key === 'dailyQuotes.getDaily') json = { quote: null, date: '2026-11-19', timezone: 'UTC', overridden: false };
    else if (empty.has(key)) json = [];
    else { missing.add(key); return route.fulfill({ status: 500, json: { error: { code: 'fixture_missing', message: key } } }); }
    return route.fulfill({ json });
  });
  async function visitOrigin() {
    await page.goto(`${origin}/privacy`);
    await page.evaluate(() => localStorage.setItem('currentWorkspaceId', 'review-a'));
    await page.goto(`${origin}/telegram`);
    await page.getByRole('heading', { name: 'Telegram', exact: true }).waitFor();
  }
  function row(title = first.title) { return page.getByRole('group', { name: title, exact: true }); }
  async function selectDestination(keyboard) {
    const field = row().getByRole('combobox').first();
    if (keyboard) { await field.focus(); await field.press('Enter'); }
    else await field.click();
    const option = page.getByRole('option', { name: 'Current team › General', exact: true });
    await option.waitFor();
    if (keyboard) {
      const search = page.getByPlaceholder('Search groups and topics', { exact: true });
      await search.fill('Current team');
      await search.press('ArrowDown');
      await search.press('Enter');
      const done = page.getByRole('dialog').getByRole('combobox', { name: 'Done', exact: true });
      if (await done.count()) await done.press('Enter');
      else await page.keyboard.press('Escape');
    } else { await option.click(); await page.keyboard.press('Escape'); }
    await row().getByRole('button', { name: 'Resume', exact: true }).waitFor();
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
  try {
    for (const width of [1440, 390]) {
      await page.setViewportSize({ width, height: 1000 });
      listFailure = true; pageFailure = true; resumeFailure = true; resumed.clear();
      await visitOrigin();
      await page.getByText("Couldn't load paused notifications", { exact: true }).first().waitFor();
      const retry = page.getByRole('button', { name: 'Retry', exact: true });
      await retry.focus(); await retry.press('Enter');
      await row().waitFor();
      const resume = row().getByRole('button', { name: 'Resume', exact: true });
      if (!await resume.isDisabled()) throw new Error('Resume is enabled without an explicit destination.');
      const more = page.getByRole('button', { name: 'Load more notifications', exact: true });
      await more.click();
      await page.getByText('Older notifications are temporarily unavailable.', { exact: true }).first().waitFor();
      if (!await row().isVisible()) throw new Error('A page failure hid already loaded jobs.');
      // The inline error owns this failure; the global refresh notice must not cover the retry control.
      const staleNotice = page.getByRole('region', { name: 'Notifications', exact: true }).locator('[role=alertdialog]').filter({ hasText: 'Some information may be out of date' });
      await page.waitForTimeout(500);
      if (await staleNotice.count()) throw new Error('A failed page raised the global refresh notice over its inline retry.');
      await more.click();
      await row(blocked.title).waitFor();
      if (await row(blocked.title).getByRole('button', { name: 'Resume', exact: true }).count()) throw new Error('A missing entity can be resumed.');
      await selectDestination(width === 390);
      if (!await resume.isEnabled()) throw new Error('A valid chosen destination did not enable Resume.');
      await resume.click();
      await row().getByRole('alert').getByText('Delivery could not be resumed. Try again.', { exact: true }).waitFor();
      const retryResume = row().getByRole('button', { name: 'Retry resume', exact: true });
      if (!await retryResume.isEnabled() || !(await row().innerText()).includes('Current team')) throw new Error('Failed Resume discarded its selection.');
      await page.screenshot({ path: `output/playwright/telegram-review-retry-${width}.png`, animations: 'disabled' });
      await retryResume.focus(); await retryResume.press('Enter');
      await row().waitFor({ state: 'hidden' });
      const recent = writes.slice(-2);
      if (recent.length !== 2 || recent.some(write => write.deliveryId !== first.id || write.workspaceId !== 'review-a' || write.groupChatId !== group.chatId || write.threadId !== null || Object.keys(write).sort().join() !== 'deliveryId,groupChatId,threadId,workspaceId')) throw new Error('Retry replaced the job, payload, workspace or target.');
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1);
      if (overflow) throw new Error(`Telegram review overflows at ${width}px.`);
    }
    // Hold an accepted A request while navigating normally to B; it must not dismiss B's job.
    await page.setViewportSize({ width: 1440, height: 1000 });
    const workspaceSwitchPhone = await page.evaluate(() => innerWidth < 768);
    resumed.clear(); holdResume = true;
    await visitOrigin(); await row().waitFor(); await selectDestination(false);
    const started = new Promise(resolve => { resumeStarted = resolve; });
    await row().getByRole('button', { name: 'Resume', exact: true }).click(); await started;
    await switchWorkspace('Review other', workspaceSwitchPhone);
    await openSettings(workspaceSwitchPhone);
    if (connectionReads.filter(read => read.workspaceId === 'review-b').length !== 2) throw new Error('The cold selected workspace did not load both deferred connections.');
    await openTelegram(); await row(other.title).waitFor();
    releaseResume(); holdResume = false; resumeStarted = null;
    await row(other.title).getByRole('button', { name: 'Resume', exact: true }).waitFor();
    if (await row(other.title).getByRole('alert').count() || !await row(other.title).getByRole('button', { name: 'Resume', exact: true }).isDisabled()) throw new Error('Origin completion changed the other workspace draft.');
    await switchWorkspace('Review origin', workspaceSwitchPhone);
    await openSettings(workspaceSwitchPhone);
    if (connectionReads.filter(read => read.workspaceId === 'review-a').length !== 2) throw new Error('Returning to the origin workspace did not load its cold deferred connections.');
    await openTelegram();
    await row(blocked.title).waitFor();
    if (await row().count()) throw new Error('Completed origin job returned after switching back.');
    manager = false;
    const readCount = reads.length;
    await page.reload();
    await page.waitForURL(`${origin}/overview`);
    if (reads.length !== readCount || await page.getByText('Notifications needing a destination', { exact: true }).count()) throw new Error('A nonmanager loaded or displayed review jobs.');
    manager = true; emptyReview = true;
    const emptyRead = page.waitForResponse(response => response.url().endsWith('/api/platform/notification-settings') && response.request().postDataJSON().operation === 'destinationReviews');
    await page.goto(`${origin}/telegram`); await emptyRead;
    await page.getByRole('heading', { name: 'Telegram', exact: true }).waitFor();
    if (await page.getByText('Notifications needing a destination', { exact: true }).count()) throw new Error('An empty review list creates an unnecessary section.');
  } finally {
    releaseResume?.();
    page.off('pageerror', recordError);
  }
  if (missing.size || errors.length) throw new Error(`Fixture failures: ${[...missing, ...errors].join('; ')}`);
  return { passed: ['manager list failure and keyboard retry', 'bounded pagination failure preserves existing jobs', 'desktop mouse and phone keyboard choose an explicit current target', 'failed Resume retains choice and retries the same job without payload replacement', 'missing entity remains blocked', 'cold deferred connection loads across normal A→B→A navigation', 'held origin response does not change another workspace', 'membership loss hides review work and stops reads'], writes, reads, connectionReads };
}
