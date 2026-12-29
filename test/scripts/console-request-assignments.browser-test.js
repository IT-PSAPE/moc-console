async (initialPage) => {
  const origin = new URL(initialPage.url()).origin;
  if (!/^http:\/\/127\.0\.0\.1:\d+$/.test(origin)) throw new Error('Use an isolated loopback preview.');
  const workspaceId = 'assignment-fixture';
  const workspace = { id: workspaceId, name: 'Production team', slug: 'production', description: null };
  const user = { id: 'signed-in', name: 'Casey', surname: 'Reviewer', email: 'casey@example.test', emailVerified: true, image: null, avatarUrl: null, telegramChatId: null, currentDuty: null, statusMessage: null };
  const admin = { id: 'admin', name: 'Admin', can_read: true, can_create: true, can_update: true, can_delete: true, can_manage_roles: true };
  const viewer = { id: 'viewer', name: 'Viewer', can_read: true, can_create: false, can_update: false, can_delete: false, can_manage_roles: false };
  const coordinator = { ...viewer, id: 'coordinator', name: 'Coordinator', can_create: true };
  const editor = { ...admin, id: 'editor', name: 'Editor', can_manage_roles: false };
  const counts = [0, 1, 3, 9, 20];
  const createdAt = '2026-11-01T12:00:00Z';
  const requests = counts.map((count, index) => ({
    id: `fixture-${count}`, title: `Production request ${count}`, status: 'not_started', category: 'video', categoryName: 'Video',
    createdAt, updatedAt: createdAt, dueDate: `2026-11-${String(10 + index).padStart(2, '0')}`,
    requestedBy: 'Production team', who: 'Media crew', what: 'Studio coverage', when: '', where: '', why: '', how: '', flow: '',
  }));
  const members = Array.from({ length: 20 }, (_, index) => ({
    ...user, id: `crew-${index}`, name: `Crew member ${String(index + 1).padStart(2, '0')}`,
    surname: index === 19 ? 'LongfamilynameWithoutBreaksForOverflow' : 'Camera', email: `crew-${index}@example.test`,
  }));
  const database = new Map(counts.map(count => [`fixture-${count}`, members.slice(0, count)]));
  const pageErrors = [];
  const writes = [];
  let writeMode = 'ok';
  let pendingPropertiesRead;
  let failDetailRead = false;
  const staticResponses = {
    'users.getProfile': user,
    'users.getPreferences': { defaultCalendarView: 'week' },
    'requests.listCategories': [{ id: 'video', key: 'video', name: 'Video', active: true }],
    'requests.list': requests,
    'requests.listArchived': [],
    'users.all': [user, ...members],
    'users.withRoles': [],
    'users.memberTypes': [],
    'equipment.list': [],
    'bookings.list': [],
    'checklists.list': [],
    'venues.list': [],
    'venues.listEvents': [],
    'venueBookings.list': [],
    'streams.list': [],
    'streams.listZoomMeetings': [], 'streams.listProviderCreateAttempts': [],
    'streams.getYouTubeConnection': null,
    'streams.getZoomConnection': null,
    'overview.scheduledMessages': [],
    'discussion.listComments': { items: [], nextCursor: null },
    'discussion.listActivity': { items: [], nextCursor: null },
    'dailyQuotes.getDaily': { quote: null, date: '2026-11-26', timezone: 'Africa/Johannesburg', overridden: false },
    'notification-settings.get': { workspaceId, timezone: 'Africa/Johannesburg', dateFormat: 'day-month-year-time' },
  };

  async function open(role, path, viewport, hasTouch = false) {
    const context = await initialPage.context().browser().newContext({ viewport, hasTouch, reducedMotion: 'reduce', timezoneId: 'Africa/Johannesburg', colorScheme: 'light' });
    const page = await context.newPage();
    page.setDefaultTimeout(7000);
    page.on('pageerror', error => pageErrors.push(error.message));
    await context.route('**/*', route => new URL(route.request().url()).origin === origin ? route.continue() : route.abort());
    await page.route('**/api/**', async route => {
      const request = route.request();
      const pathname = new URL(request.url()).pathname;
      if (pathname === '/api/auth/get-session') return route.fulfill({ json: { session: { id: 'assignment-session', userId: user.id, expiresAt: '2099-01-01T00:00:00Z' }, user } });
      if (/\/api\/notif/.test(pathname)) return route.fulfill({ json: { ok: true } });
      const { operation, input } = request.postDataJSON() ?? {};
      const key = `${pathname.split('/').pop()}.${operation}`;
      if (key === 'workspaces.directory') return route.fulfill({ json: { workspaces: [workspace], memberships: [{ workspaceId, userId: user.id, role }] } });
      if (key === 'requests.getById') return route.fulfill({ json: requests.find(record => record.id === input.id) ?? null });
      if (key === 'requests.listAssignees') return route.fulfill({ json: Object.fromEntries([...database].filter(([, people]) => people.length > 0)) });
      if (key === 'users.requestAssignees') {
        if (pendingPropertiesRead) await pendingPropertiesRead;
        if (failDetailRead) return route.fulfill({ status: 503, json: { error: { code: 'unavailable', message: 'Unable to verify the list.' } } });
        return route.fulfill({ json: database.get(input.requestId) ?? [] });
      }
      if (key === 'requests.addAssignee' || key === 'requests.removeAssignee') {
        if (request.headers()['x-moc-workspace'] !== workspaceId) throw new Error('Assignment used the wrong workspace');
        writes.push({ key, mode: writeMode, ...input });
        if (writeMode === 'failed') return route.fulfill({ status: 503, json: { error: { code: 'unavailable', message: 'Assignment service unavailable.' } } });
        if (writeMode === 'stale') return route.fulfill({ json: false });
        const people = database.get(input.requestId);
        if (key === 'requests.removeAssignee') {
          database.set(input.requestId, people.filter(member => member.id !== input.userId));
          return route.fulfill({ json: null });
        }
        if (people.some(member => member.id === input.userId)) return route.fulfill({ json: false });
        database.set(input.requestId, [...people, [user, ...members].find(member => member.id === input.userId)]);
        return route.fulfill({ json: true });
      }
      if (Object.hasOwn(staticResponses, key)) return route.fulfill({ json: staticResponses[key] });
      return route.fulfill({ status: 404, json: { error: { code: 'fixture_missing', message: key } } });
    });
    await page.goto(origin + path);
    return { context, page };
  }

  function exactButton(page, name) { return page.getByRole('button', { name, exact: true }); }
  function requestRow(page, count, role = 'button') { return page.getByRole(role, { name: new RegExp(`^Production request ${count}(?!\\d)`) }); }
  function preview(page, count) { return exactButton(page, `View ${count} assignee${count === 1 ? '' : 's'}`); }
  function dialog(page) { return page.getByRole('dialog', { name: 'Assigned members', exact: true }); }

  function scopeControl(page) { return page.getByRole('group', { name: 'Request scope', exact: true }); }

  async function openOptions(page) {
    await exactButton(page, 'Request options').click();
    await scopeControl(page).waitFor();
  }

  async function closeOptions(page) {
    await page.keyboard.press('Escape');
    await scopeControl(page).waitFor({ state: 'hidden' });
  }

  async function scope(page, present, hidden) {
    await openOptions(page);
    for (const key of ['All', present, 'Due soon', 'Overdue']) await exactButton(scopeControl(page), key).waitFor();
    await exactButton(scopeControl(page), hidden).waitFor({ state: 'hidden' });
    await closeOptions(page);
  }

  async function chooseScope(page, name) {
    await openOptions(page);
    await exactButton(scopeControl(page), name).click();
    await closeOptions(page);
  }

  async function capture(page, name) {
    await page.screenshot({ path: `output/quality/workflow/assign/${name}.png`, animations: 'disabled' });
  }

  async function inspectPreview(page, count) {
    const panel = dialog(page);
    await panel.waitFor();
    const countRendered = await panel.getByRole('listitem').count();
    if (countRendered !== count) throw new Error(`Assignee preview rendered ${countRendered} instead of ${count} names.`);
    const bounds = await panel.boundingBox();
    const viewport = page.viewportSize();
    if (!bounds || bounds.x < 0 || bounds.y < 0 || bounds.x + bounds.width > viewport.width + 1 || bounds.y + bounds.height > viewport.height + 1) {
      throw new Error('Assignee preview overflowed the viewport.');
    }
    if (count !== 20) return;
    const list = panel.getByRole('region', { name: 'Assignee list' });
    const scrolling = await list.evaluate(element => ({ width: element.clientWidth, totalWidth: element.scrollWidth, height: element.clientHeight, totalHeight: element.scrollHeight }));
    if (scrolling.totalHeight <= scrolling.height || scrolling.totalWidth > scrolling.width + 1) throw new Error('Long assignee list does not scroll vertically inside the popover.');
    await list.evaluate(element => { element.scrollTop = element.scrollHeight; });
    await list.getByText(/LongfamilynameWithoutBreaksForOverflow/).waitFor();
    const bottom = await list.evaluate(element => element.scrollTop > 0);
    if (!bottom) throw new Error('The last assigned name is not reachable.');
  }

  const desktop = await open(admin, '/requests?workView=assigned&q=Production', { width: 1440, height: 640 });
  try {
    const page = desktop.page;
    await scope(page, 'Unassigned', 'Mine');
    await requestRow(page, 0).waitFor();
    await page.waitForURL(url => !url.searchParams.has('workView') && url.searchParams.get('q') === 'Production');
    await requestRow(page, 0).locator('..').locator('..').getByRole('button', { name: /View .*assignee/ }).waitFor({ state: 'hidden' });
    for (const count of counts.slice(1)) {
      await preview(page, count).hover();
      await inspectPreview(page, count);
      if (count === 20) {
        if (await dialog(page).getAttribute('data-side') !== 'top') throw new Error('The last row preview did not flip above the low anchor.');
        await capture(page, 'desktop-hover-twenty');
        await page.keyboard.press('Escape');
        await dialog(page).waitFor({ state: 'hidden' });
        await page.waitForTimeout(250);
        if (await dialog(page).isVisible()) throw new Error('Escape reopened the popover while the pointer remained on the trigger.');
      }
      await page.mouse.move(10, 10);
      await dialog(page).waitFor({ state: 'hidden' });
    }

    await page.keyboard.press('Tab');
    await preview(page, 3).focus();
    await inspectPreview(page, 3);
    await page.keyboard.press('Tab');
    await page.waitForFunction(() => document.activeElement?.getAttribute('aria-label') === 'Assignee list');
    await capture(page, 'desktop-keyboard-three');
    await page.keyboard.press('Escape');
    await dialog(page).waitFor({ state: 'hidden' });
    await page.waitForFunction(() => document.activeElement?.getAttribute('aria-label') === 'View 3 assignees');

    await chooseScope(page, 'Unassigned');
    await requestRow(page, 0).waitFor();
    await requestRow(page, 1).waitFor({ state: 'hidden' });
    let finishRead;
    pendingPropertiesRead = new Promise(resolve => { finishRead = resolve; });
    await requestRow(page, 0).click();
    const loading = page.getByRole('status').filter({ hasText: 'Loading assignees' });
    await loading.waitFor();
    if (await loading.getByRole('button').count()) throw new Error('Assignee property remained interactive while loading.');
    const busyRow = loading.locator('xpath=../..');
    if (await busyRow.getAttribute('aria-busy') !== 'true') throw new Error('Assignee loading row is not exposed as busy.');
    if (await busyRow.getByText('No assignees', { exact: true }).count()) throw new Error('An empty assignee label flashed while the list was loading.');
    const skeletons = loading.locator('[data-slot="skeleton"]');
    if (await skeletons.count() !== 2) throw new Error('Assignee property does not render its avatar and label skeletons.');
    for (const skeleton of await skeletons.all()) {
      if (await skeleton.getAttribute('aria-hidden') !== 'true') throw new Error('Decorative assignee skeleton is exposed to assistive technology.');
    }
    const loadingRowHeight = (await busyRow.boundingBox()).height;
    finishRead();
    pendingPropertiesRead = undefined;
    const manage = exactButton(page, 'Assign request members');
    await manage.waitFor();
    const readyRowHeight = (await manage.locator('xpath=../..').boundingBox()).height;
    if (Math.abs(readyRowHeight - loadingRowHeight) > 1) throw new Error('Assignee property row jumped after loading.');
    await manage.click();
    const chooseMember = page.getByRole('button', { name: /^(CR\s+)?Casey Reviewer$/ });
    const removeMember = exactButton(page, 'Remove Casey Reviewer');
    const notifications = page.getByRole('region', { name: 'Notifications' });
    const success = notifications.getByText('Assigned Casey', { exact: true });
    const failed = notifications.getByText("Couldn't assign member", { exact: true });

    writeMode = 'stale';
    await chooseMember.click();
    await failed.waitFor();
    await notifications.getByText(/did not appear in the confirmed assignee list/).waitFor();
    if (await success.isVisible()) throw new Error('A stale assignment showed success.');
    await requestRow(page, 0).waitFor();

    writeMode = 'failed';
    await chooseMember.click();
    await notifications.getByText('Assignment service unavailable.', { exact: true }).waitFor();
    if (await success.isVisible()) throw new Error('A failed assignment showed success.');

    writeMode = 'ok';
    pendingPropertiesRead = new Promise(resolve => { finishRead = resolve; });
    await chooseMember.click();
    try {
      await removeMember.waitFor();
      await manage.getByText('1 assignee', { exact: true }).waitFor();
      if (!await removeMember.isDisabled() || await success.isVisible()) throw new Error('Pending assignment allowed a duplicate or showed success prematurely.');
      await requestRow(page, 0).waitFor();
    } finally {
      finishRead();
      pendingPropertiesRead = undefined;
    }
    await success.waitFor();
    await requestRow(page, 0).waitFor({ state: 'hidden' });
    await manage.getByText('1 assignee', { exact: true }).waitFor();
    await capture(page, 'desktop-confirmed-assignment');
    const undoAssignment = exactButton(page, 'Undo');
    await undoAssignment.waitFor();
    const writesBeforePermissionLoss = writes.length;
    admin.can_delete = false;
    await page.evaluate(() => window.dispatchEvent(new Event('focus')));
    await removeMember.waitFor({ state: 'hidden' });
    await undoAssignment.waitFor({ state: 'hidden' });
    if (!database.get('fixture-0').some(member => member.id === user.id)) throw new Error('Revoking remove permission changed the confirmed assignment.');
    if (writes.length !== writesBeforePermissionLoss) throw new Error('A stale assignment Undo wrote after remove permission was revoked.');
    admin.can_delete = true;
    await page.evaluate(() => window.dispatchEvent(new Event('focus')));
    await removeMember.waitFor();
    await page.keyboard.press('Escape');
    await chooseScope(page, 'All');
    await requestRow(page, 0).waitFor();
    await requestRow(page, 0).locator('..').locator('..').getByRole('button', { name: 'View 1 assignee', exact: true }).waitFor();

    const mobile = await open(viewer, '/requests?workView=unassigned', { width: 390, height: 844 }, true);
    try {
      const phone = mobile.page;
      await scope(phone, 'Mine', 'Unassigned');
      await phone.waitForURL(url => !url.searchParams.has('workView'));
      await preview(phone, 20).tap();
      await inspectPreview(phone, 20);
      await capture(phone, 'phone-touch-twenty');
      if (new URL(phone.url()).pathname !== '/requests') throw new Error('Tapping the assignees opened the request record.');
      await phone.getByRole('heading', { name: 'Requests', exact: true }).tap();
      await dialog(phone).waitFor({ state: 'hidden' });
      await chooseScope(phone, 'Mine');
      await requestRow(phone, 0, 'link').waitFor();
      await requestRow(phone, 1, 'link').waitFor({ state: 'hidden' });
      const target = await preview(phone, 1).boundingBox();
      if (!target || target.width < 44 || target.height < 44) throw new Error('A single assignee needs a 44 px touch target.');
      await capture(phone, 'phone-viewer-mine');
      await requestRow(phone, 0, 'link').tap();
      await preview(phone, 1).tap();
      await dialog(phone).getByText('Casey Reviewer', { exact: true }).waitFor();
      await exactButton(phone, 'Assign request members').waitFor({ state: 'hidden' });
    } finally { await mobile.context.close(); }

    await manage.click();
    await removeMember.click();
    await notifications.getByText('Removed Casey', { exact: true }).waitFor();
    await manage.getByText('Assign members…', { exact: true }).waitFor();
    await page.keyboard.press('Escape');
    await chooseScope(page, 'Unassigned');
    await requestRow(page, 0).waitFor();
    failDetailRead = true;
    await page.goto(origin + '/requests/fixture-0');
    const retry = exactButton(page, 'Retry loading assignees');
    await retry.waitFor();
    failDetailRead = false;
    await retry.click();
    await manage.waitFor();
  } finally { await desktop.context.close(); }

  for (const role of [editor, coordinator]) {
    const custom = await open(role, '/requests?workView=assigned', { width: 900, height: 800 });
    try {
      await scope(custom.page, 'Unassigned', 'Mine');
      await custom.page.waitForURL(url => !url.searchParams.has('workView'));
    } finally { await custom.context.close(); }
  }

  if (writes.map(write => write.mode).join(',') !== 'stale,failed,ok,ok') throw new Error(`Unexpected assignment writes: ${JSON.stringify(writes)}`);
  if (pageErrors.length) throw new Error(pageErrors.join('\n'));
  return { output: 'output/quality/workflow/assign', tested: 'desktop hover and keyboard, touch preview, 0/1/3/9/20, stale and failed writes, confirmed assignment/removal, undo dismissed without writing after permission loss, admin/editor/custom/viewer scopes' };
}
