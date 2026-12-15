async (initialPage) => {
  const origin = new URL(initialPage.url()).origin;
  if (!/^http:\/\/127\.0\.0\.1:\d+$/.test(origin)) throw new Error('Use an isolated loopback preview.');
  const workspaceId = 'request-tracking-workspace';
  const archivedCode = 'REQ-CDE456AABBCC';
  const activeCode = 'REQ-ABC123';
  const absentCode = 'REQ-000000';
  const stamp = '2026-11-19T05:00:00.123456Z';
  const user = { id: 'tracker-test', name: 'Tumi', surname: 'Mokoena', email: 'tracker-test@example.test', emailVerified: true, image: null };
  const workspace = { id: workspaceId, name: 'Media team', slug: 'media-team', description: null };
  const role = { id: 'viewer-role', name: 'Viewer', can_read: true, can_update: false, can_create: false, can_delete: false };
  const common = { category: 'video', categoryName: 'Video', createdAt: stamp, updatedAt: stamp, dueDate: null, requestedBy: 'Crew', who: '', what: '', when: '', where: '', why: '', how: '', flow: '' };
  const archived = { ...common, id: '00000000-0000-4000-8000-000000000010', title: 'Archive the graduation recording', status: 'archived' };
  const active = { ...common, id: '00000000-0000-4000-8000-000000000011', title: 'Film a rehearsal', status: 'not_started' };
  const calls = [];
  const pageErrors = [];
  const lookups = [];
  const staleStarted = Promise.withResolvers();
  const releaseStaleLookup = Promise.withResolvers();
  let delayNextLookup = false;
  let failNextLookupPage = null;
  const unavailable = { status: 503, json: { error: { code: 'unavailable', message: 'Fixture lookup unavailable' } } };
  const resultsByCode = new Map([[archivedCode, archived], [activeCode, active]]);
  const responses = {
    'workspaces.directory': { workspaces: [workspace], memberships: [{ workspaceId, userId: user.id, role }] },
    'users.getProfile': { ...user, avatarUrl: null, telegramChatId: null, currentDuty: null, statusMessage: null },
    'users.getPreferences': { defaultCalendarView: 'week' },
    'requests.listCategories': [{ id: 'video', key: 'video', name: 'Video', active: true }],
    'requests.list': [active],
    'requests.listArchived': [archived],
    'requests.listAssignedIds': [],
    'requests.listAssignees': {},
    'users.all': [],
    'users.requestAssignees': [],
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
    'dailyQuotes.getDaily': { quote: null, date: '2026-11-19', timezone: 'Africa/Johannesburg', overridden: false },
    'notification-settings.get': { workspaceId, timezone: 'Africa/Johannesburg', dateFormat: 'day-month-year-time' },
  };

  async function open(viewport, path) {
    const context = await initialPage.context().browser().newContext({ viewport, reducedMotion: 'reduce', hasTouch: viewport.width < 768 });
    const page = await context.newPage();
    page.on('pageerror', error => pageErrors.push(error.message));
    await context.route('**/*', route => new URL(route.request().url()).origin === origin ? route.continue() : route.abort());
    await page.route('**/api/**', async route => {
      const request = route.request();
      const pathname = new URL(request.url()).pathname;
      if (pathname === '/api/auth/get-session') return route.fulfill({ json: { session: { id: 'tracking-session', userId: user.id, expiresAt: '2099-01-01T00:00:00Z' }, user } });
      const { operation, input } = request.postDataJSON() ?? {};
      const key = `${pathname.split('/').pop()}.${operation}`;
      calls.push(key);
      if (key === 'requests.getById') return route.fulfill({ json: [active, archived].find(record => record.id === input.id) ?? null });
      if (key === 'requests.findByTrackingCode') {
        const selectedWorkspace = request.headers()['x-moc-workspace'];
        lookups.push([selectedWorkspace, input.trackingCode, request.method(), request.url()]);
        if (delayNextLookup) {
          delayNextLookup = false;
          staleStarted.resolve();
          await releaseStaleLookup.promise;
          return route.fulfill(unavailable);
        }
        if (page === failNextLookupPage) {
          failNextLookupPage = null;
          return route.fulfill(unavailable);
        }
        return route.fulfill({ json: selectedWorkspace === workspaceId ? resultsByCode.get(input.trackingCode) ?? null : null });
      }
      if (Object.hasOwn(responses, key)) return route.fulfill({ json: responses[key] });
      return route.fulfill({ status: 404, json: { error: { code: 'fixture_missing', message: key } } });
    });
    await page.goto(origin + path);
    return { context, page };
  }

  async function assertURL(page, path, selectedId) {
    await page.waitForURL(url => url.pathname === path && url.searchParams.get('selected') === selectedId);
    if (/req-/i.test(page.url())) throw new Error('A tracking code was added to the current URL');
  }

  async function recoverWorkspaceLookup(page, code, isPhone) {
    let searchEverything;
    if (isPhone) {
      const moreTrigger = page.getByRole('navigation', { name: 'Main navigation', exact: true }).getByRole('button', { name: 'More', exact: true });
      await moreTrigger.tap();
      const moreDialog = page.getByRole('dialog', { name: 'More', exact: true });
      searchEverything = moreDialog.getByRole('button', { name: 'Search everything', exact: true });
      await searchEverything.click();
    } else {
      await page.getByRole('button', { name: 'Search', exact: true }).click();
    }
    const input = page.getByPlaceholder('Search records and pages');
    failNextLookupPage = page;
    await input.fill(code);
    const dialog = page.getByRole('dialog', { name: 'Search', exact: true });
    const retry = dialog.getByRole('button', { name: 'Retry', exact: true });
    await retry.waitFor();
    await dialog.getByRole('status').filter({ hasText: 'Tracking code lookup failed' }).waitFor();
    await page.screenshot({ path: `output/quality/workflow/lookup/recovery-${isPhone ? 'phone' : 'desktop'}.png` });
    if (isPhone) await retry.tap();
    else {
      await input.press('Tab');
      if (!await retry.evaluate(element => element === element.ownerDocument.activeElement)) throw new Error('Keyboard focus did not reach Retry');
      await retry.press('Shift+Tab');
      await input.press('Enter');
    }
    await dialog.getByRole('status').filter({ hasText: 'One matching request' }).waitFor();
    if (await input.inputValue() !== code) throw new Error('Retry changed the query');
    if (!await input.evaluate(element => element === element.ownerDocument.activeElement)) throw new Error('Retry lost focus in the dialog');
    if (await retry.count()) throw new Error('Retry remained after recovery');
    if (isPhone) {
      await page.keyboard.press('Escape');
      await dialog.waitFor({ state: 'hidden' });
      await searchEverything.and(page.locator(':focus')).waitFor();
      await searchEverything.click();
      const reopenedDialog = page.getByRole('dialog', { name: 'Search', exact: true });
      const reopenedInput = reopenedDialog.getByPlaceholder('Search records and pages');
      await reopenedInput.fill(code);
      await reopenedDialog.getByRole('status').filter({ hasText: 'One matching request' }).waitFor();
      return reopenedInput;
    }
    return input;
  }

  const desktop = await open({ width: 1440, height: 900 }, `/requests?view=kanban&category=audio&filterScope=${workspaceId}&workView=assigned`);
  const phone = await open({ width: 320, height: 720 }, '/requests');
  try {
    const search = desktop.page.getByLabel('Search requests', { exact: true });
    await search.fill('REQ-CDE');
    await desktop.page.getByText('Enter the full request tracking code', { exact: true }).waitFor();
    if (lookups.length) throw new Error('Partial code requested a server lookup');
    await search.fill(`  ${archivedCode.toLowerCase()}  `);
    const archivedRow = desktop.page.getByRole('button', { name: new RegExp(archived.title) });
    await archivedRow.waitFor();
    if (!desktop.page.url().includes('category=audio') || !desktop.page.url().includes('workView=assigned')) throw new Error('Exact lookup changed collection filters');
    await desktop.page.screenshot({ path: 'output/quality/workflow/lookup/requests-desktop.png' });
    await archivedRow.click();
    await assertURL(desktop.page, '/requests', archived.id);
    if (new URL(desktop.page.url()).searchParams.get('view') === 'kanban') throw new Error('Opening an exact match must select the List detail route');
    const closeDetail = desktop.page.getByRole('button', { name: 'Close request', exact: true });
    await closeDetail.waitFor();
    await desktop.page.getByRole('button', { name: 'Edit Request title', exact: true }).waitFor();
    await closeDetail.click();
    await search.fill(absentCode);
    await desktop.page.getByText('No request matches this tracking code', { exact: true }).waitFor();

    const menuInput = await recoverWorkspaceLookup(desktop.page, archivedCode, false);
    await desktop.page.screenshot({ path: 'output/quality/workflow/lookup/workspace-search-desktop.png' });
    delayNextLookup = true;
    await menuInput.fill(absentCode);
    await staleStarted.promise;
    await menuInput.fill(archivedCode);
    const archivedOption = desktop.page.getByRole('option', { name: new RegExp(archived.title) });
    await archivedOption.waitFor();
    const staleResponse = desktop.page.waitForResponse(response => response.status() === 503 && response.request().postDataJSON()?.input?.trackingCode === absentCode);
    releaseStaleLookup.resolve();
    await (await staleResponse).finished();
    await desktop.page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
    await archivedOption.waitFor();
    if (await desktop.page.getByRole('button', { name: 'Retry', exact: true }).count()) throw new Error('A stale lookup showed its failure for the current query');
    await menuInput.press('Enter');
    await assertURL(desktop.page, '/requests', archived.id);
    await desktop.page.getByRole('heading', { name: 'Requests', exact: true }).and(desktop.page.locator(':focus')).waitFor();
    await desktop.page.getByRole('button', { name: 'Edit Request title', exact: true }).waitFor();
    await desktop.page.reload();
    await desktop.page.getByRole('button', { name: 'Edit Request title', exact: true }).waitFor();

    const phoneSearch = phone.page.getByLabel('Search requests', { exact: true });
    await phoneSearch.fill(activeCode);
    const activeLink = phone.page.getByRole('link', { name: new RegExp(active.title) });
    await activeLink.waitFor();
    await phone.page.screenshot({ path: 'output/quality/workflow/lookup/requests-phone.png' });
    await activeLink.tap();
    await assertURL(phone.page, `/requests/${active.id}`, null);
    await phone.page.waitForFunction(() => document.activeElement?.id === 'main-content');
    await phone.page.getByRole('link', { name: 'Back to requests', exact: true }).click();
    await assertURL(phone.page, '/requests', null);
    await phone.page.getByRole('link', { name: new RegExp(active.title) }).waitFor();
    await phone.page.waitForFunction(id => document.activeElement?.getAttribute('data-detail-trigger') === `/requests/${id}`, active.id);
    await recoverWorkspaceLookup(phone.page, archivedCode, true);
    await phone.page.screenshot({ path: 'output/quality/workflow/lookup/workspace-search-phone.png' });
    await phone.page.getByRole('option', { name: new RegExp(archived.title) }).tap();
    await assertURL(phone.page, `/requests/${archived.id}`, null);
    await phone.page.getByRole('heading', { name: archived.title, exact: true }).and(phone.page.locator(':focus')).waitFor();
    if (lookups.some(([scope, code, method, url]) => scope !== workspaceId || ![archivedCode, activeCode, absentCode].includes(code) || method !== 'POST' || url.includes(code))) {
      throw new Error('Lookup should use a normalized exact code in a workspace-scoped POST body');
    }
    if (pageErrors.length) throw new Error(pageErrors.join(', '));
    return 'Requests and workspace search locate active and archived records without writing tracking codes to the URL. Collection detail navigation focuses main content, Back restores the originating row, and Search everything focuses the destination heading on desktop and phone.';
  } catch (error) {
    throw new Error(`${error.message}\n${JSON.stringify({ calls, lookups, pageErrors })}`);
  } finally {
    releaseStaleLookup.resolve();
    await desktop.context.close();
    await phone.context.close();
  }
}
