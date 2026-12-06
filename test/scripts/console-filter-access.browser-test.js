// Run against the isolated production preview with Playwright CLI.
// API fixtures are read-only; unrecognized operations fail without live writes.
async (page) => {
  const origin = new URL(page.url()).origin;
  if (!/^http:\/\/127\.0\.0\.1:\d+$/.test(origin)) throw new Error('Use an isolated loopback preview.');
  const user = { id: 'filter-user', email: 'filters@example.test', name: 'Filter', surname: 'Reviewer', emailVerified: true, image: null };
  const reader = { id: 'filter-reader', name: 'Reader', can_create: false, can_read: true, can_update: false, can_delete: false, can_manage_roles: false };
  let role = reader;
  const workspaceId = 'filter-workspace';
  const missing = new Set();
  const pageErrors = [];
  const evidence = [];
  const empty = new Set(['requests.list', 'requests.listArchived', 'requests.listAssignedIds', 'requests.listAssignees', 'checklists.list', 'bookings.list', 'equipment.list', 'venues.list', 'venues.listEvents', 'venueBookings.list', 'streams.list', 'streams.listZoomMeetings', 'overview.scheduledMessages', 'users.all', 'users.requestAssignees', 'users.withRoles', 'users.invitations', 'users.memberTypes', 'broadcasts.list', 'telegram.listGroups', 'notification-settings.templates', 'notification-settings.telegramGroups']);
  function recordError(error) { pageErrors.push(error.message); }
  page.on('pageerror', recordError);
  await page.unroute('**/api/**');
  await page.route('**/api/**', async route => {
    const path = new URL(route.request().url()).pathname;
    if (path === '/api/auth/get-session') return route.fulfill({ json: { session: { id: 'filter-session', userId: user.id, expiresAt: '2099-01-01T00:00:00Z' }, user } });
    if (!path.startsWith('/api/platform/')) { missing.add(path); return route.fulfill({ status: 404, json: { error: { code: 'fixture_missing', message: path } } }); }
    const { operation } = route.request().postDataJSON();
    const key = `${path.split('/').pop()}.${operation}`;
    let json;
    if (key === 'users.getProfile') json = { ...user, avatarUrl: null, telegramChatId: null, currentDuty: null, statusMessage: null };
    else if (key === 'users.availableRoles') json = [role];
    else if (key === 'users.getPreferences') json = { defaultCalendarView: 'week', overviewItemKinds: ['request'] };
    else if (key === 'workspaces.directory') json = { workspaces: [{ id: workspaceId, name: 'Filter checks', slug: 'filter-checks', description: null }], memberships: [{ workspaceId, userId: user.id, role }] };
    else if (key === 'dailyQuotes.getDaily') json = { quote: null, date: '2026-11-18', timezone: 'Africa/Johannesburg', overridden: false };
    else if (key === 'requests.listCategories') json = [{ id: 'video', key: 'video', name: 'Video', description: null, active: true }];
    else if (key === 'notification-settings.get') json = { workspaceId, timezone: 'Africa/Johannesburg', dateFormat: 'day-month-year-time', autoArchiveCompletedRequestsDays: 7, autoArchiveReturnedBookingsDays: 7 };
    else if (key === 'notification-settings.destinationReviews') json = { items: [], nextCursor: null };
    else if (key === 'streams.getYouTubeConnection') json = { id: 'filter-youtube', workspaceId, channelId: 'filter-channel', channelTitle: 'Filter channel', connectedBy: user.id, createdAt: '2026-11-01T00:00:00Z', tokenExpiresAt: '2099-01-01T00:00:00Z', status: 'active', presets: null };
    else if (key === 'streams.getZoomConnection') json = { id: 'filter-zoom', workspaceId, zoomUserId: 'filter-zoom-user', email: user.email, displayName: 'Filter reviewer', connectedBy: user.id, createdAt: '2026-11-01T00:00:00Z', status: 'active' };
    else if (empty.has(key)) json = [];
    else { missing.add(key); return route.fulfill({ status: 500, json: { error: { code: 'fixture_missing', message: key } } }); }
    return route.fulfill({ json });
  });

  async function waitForDialog() {
    const dialog = page.getByRole('dialog');
    await dialog.waitFor();
    await dialog.evaluate(async element => {
      await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
      await Promise.all(element.getAnimations({ subtree: true }).map(animation => animation.finished.catch(() => undefined)));
    });
  }

  async function expectControlState(control, selector, message) {
    try {
      await control.and(page.locator(selector)).waitFor({ timeout: 4_000 });
    } catch (cause) {
      throw new Error(message, { cause });
    }
  }

  async function assertEdgeToEdge(dialog, label, width) {
    const bounds = await dialog.boundingBox();
    if (!bounds || bounds.x !== 0 || bounds.y !== 0 || bounds.width !== width || bounds.height !== 844) {
      throw new Error(`${label} did not fill the viewport edge to edge: ${JSON.stringify(bounds)}`);
    }
    const hasHandleRow = await dialog.evaluate(element => [...element.children].some(child => child.getAttribute('aria-hidden') === 'true' && child.classList.contains('h-11')));
    if (hasHandleRow) throw new Error(`${label} retained the mobile sheet-handle row`);
  }

  async function checkFocusedControl(surface) {
    const focused = await page.evaluate(() => {
      const element = document.activeElement;
      if (!(element instanceof HTMLElement)) return null;
      const control = element.closest('[data-ui-control]') ?? element.closest('[class*="focus-within:ring"]') ?? element;
      const rect = control.getBoundingClientRect();
      const style = getComputedStyle(control);
      let visibleTop = 0;
      let visibleBottom = window.innerHeight;
      let parent = control.parentElement;
      while (parent) {
        if (/(auto|scroll|hidden|clip)/.test(getComputedStyle(parent).overflowY)) {
          const bounds = parent.getBoundingClientRect();
          visibleTop = Math.max(visibleTop, bounds.top);
          visibleBottom = Math.min(visibleBottom, bounds.bottom);
        }
        parent = parent.parentElement;
      }
      return { name: element.getAttribute('aria-label') ?? element.closest('label')?.textContent?.trim() ?? element.textContent?.trim() ?? element.tagName, top: rect.top, bottom: rect.bottom, left: rect.left, right: rect.right, width: window.innerWidth, visibleTop, visibleBottom, focusVisible: element.matches(':focus-visible') || (control !== element && control.matches(':focus-within')), outline: style.outlineWidth, outlineStyle: style.outlineStyle, shadow: style.boxShadow };
    });
    if (!focused || focused.top < focused.visibleTop - 1 || focused.bottom > focused.visibleBottom + 1 || focused.left < -1 || focused.right > focused.width + 1) throw new Error(`${surface}: keyboard focus is clipped or outside viewport: ${JSON.stringify(focused)}`);
    if (!focused.focusVisible || (focused.outlineStyle === 'none' && focused.shadow === 'none')) throw new Error(`${surface}: keyboard focus is not visibly indicated: ${JSON.stringify(focused)}`);
    return focused;
  }

  async function finishWithKeyboard(surface) {
    const visited = [];
    for (let index = 0; index < 90; index += 1) {
      await page.keyboard.press('Tab');
      const focused = await checkFocusedControl(surface);
      visited.push(focused.name);
      if (focused.name === 'Done') {
        if (!surface.endsWith(' sort')) await page.screenshot({ path: `output/playwright/filter-keyboard-${surface.replaceAll(' ', '-').toLowerCase()}.png` });
        await page.keyboard.press('Enter');
        await page.getByRole('button', { name: 'Done', exact: true }).waitFor({ state: 'hidden' });
        return visited;
      }
    }
    throw new Error(`${surface}: Done was not reachable using Tab: ${visited.join(', ')}`);
  }

  async function testNavigation(touch) {
    const bar = page.getByRole('navigation', { name: 'Main navigation', exact: true });
    const trigger = bar.getByRole('button', { name: 'More', exact: true });
    const sheet = page.getByRole('dialog', { name: 'More', exact: true });
    const broadcast = sheet.getByRole('link', { name: 'Broadcasts', exact: true });
    const account = page.getByRole('button', { name: /Account menu for/ });

    async function assertGroup(name, expectedLinks) {
      const group = sheet.getByRole('group', { name, exact: true });
      const links = (await group.getByRole('link').allTextContents()).map(label => label.trim());
      if (JSON.stringify(links) !== JSON.stringify(expectedLinks)) throw new Error(`Unexpected ${name} destinations: ${links.join(', ')}`);
    }

    async function assertCurrent(control) {
      await control.and(page.locator('[aria-current]')).waitFor();
      if (await bar.locator('[aria-current]').count() !== 1) throw new Error('Expected one current item in the bottom navigation');
    }

    async function tap(control) {
      await control.waitFor();
      const bounds = await control.boundingBox();
      const viewport = page.viewportSize();
      if (!bounds || bounds.height < 44 || bounds.x < 0 || bounds.y < 0 || bounds.x + bounds.width > viewport.width || bounds.y + bounds.height > viewport.height) throw new Error('Navigation target is clipped or below 44px');
      await touch.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: bounds.x + bounds.width / 2, y: bounds.y + bounds.height / 2 }] });
      await touch.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    }

    async function assertClosedWithFocus() {
      await sheet.waitFor({ state: 'hidden' });
      await trigger.and(page.locator(':focus')).waitFor();
    }

    for (const width of [390, 320]) {
      await page.setViewportSize({ width, height: 844 });
      role = { ...reader, id: 'filter-admin', name: 'Admin', can_update: true, can_manage_roles: true };
      await page.goto(`${origin}/equipment`);
      await page.getByRole('heading', { name: 'Equipment', exact: true }).waitFor();
      const controls = bar.locator('a, button');
      const labels = (await controls.allTextContents()).map(label => label.trim());
      if (labels.join(',') !== 'Overview,Work,Checklists,More') throw new Error(`Unexpected bottom navigation: ${labels.join(', ')}`);
      const bounds = await bar.boundingBox();
      const accountBounds = await account.boundingBox();
      const mainBounds = await page.locator('#main-content').boundingBox();
      if (bounds.y + bounds.height !== 844 || bounds.width !== width || mainBounds.y + mainBounds.height > bounds.y || accountBounds.y > 20) throw new Error('Mobile navigation, content, or account menu is misplaced');
      for (const control of await controls.all()) {
        const item = await control.boundingBox();
        if (item.height < 44 || item.width < 44) throw new Error('Bottom navigation target is below 44px');
      }
      await assertCurrent(trigger);
      await page.screenshot({ path: `output/playwright/console-bottom-navigation-${width}.png` });
      if (width === 390) await tap(trigger);
      else { await trigger.focus(); await trigger.press('Enter'); }
      await waitForDialog();
      await assertEdgeToEdge(sheet, 'More', width);
      await assertGroup('Work', ['Requests', 'Equipment bookings', 'Venue bookings']);
      await assertGroup('Production', ['Streams', 'Broadcasts']);
      await assertGroup('Communications', ['Messages', 'Telegram']);
      await assertGroup('People & resources', ['Members', 'Equipment', 'Venues', 'Daily quotes']);
      if (await sheet.getByRole('link').count() !== 11) throw new Error('More duplicated a primary destination');
      const searchEverything = sheet.getByRole('button', { name: 'Search everything', exact: true });
      await searchEverything.waitFor();
      const searchPrecedesGroups = await sheet.evaluate(element => {
        const searchButton = [...element.querySelectorAll('button')].find(button => button.textContent?.trim() === 'Search everything');
        const firstGroup = element.querySelector('[role="group"][aria-label="Work"]');
        return Boolean(searchButton && firstGroup && (searchButton.compareDocumentPosition(firstGroup) & Node.DOCUMENT_POSITION_FOLLOWING));
      });
      if (!searchPrecedesGroups) throw new Error('Search everything is not before the More destinations');
      await page.screenshot({ path: `output/playwright/console-more-navigation-${width}.png` });
      await searchEverything.click();
      const searchDialog = page.getByRole('dialog', { name: 'Search', exact: true });
      const searchInput = searchDialog.getByRole('combobox', { name: 'Search', exact: true });
      await searchInput.and(page.locator(':focus')).waitFor();
      await page.keyboard.press('Escape');
      await searchDialog.waitFor({ state: 'hidden' });
      await sheet.waitFor();
      await searchEverything.and(page.locator(':focus')).waitFor();
      if (width === 390) await tap(broadcast);
      else {
        for (let index = 0; index < 8 && !await broadcast.evaluate(el => el === document.activeElement); index++) await page.keyboard.press('Tab');
        if ((await checkFocusedControl('More Broadcast link')).name !== 'Broadcasts') throw new Error('Broadcasts is missing from the sheet keyboard order');
        await page.keyboard.press('Enter');
      }
      await page.waitForURL('**/broadcasts');
      // Following a link moves focus to the destination's page title instead of back to More.
      await sheet.waitFor({ state: 'hidden' });
      await page.getByRole('heading', { name: 'Broadcasts', exact: true }).and(page.locator(':focus')).waitFor();
      await assertCurrent(trigger);
      await trigger.click();
      if (await broadcast.getAttribute('aria-current') !== 'page') throw new Error('More lost the current Broadcasts destination');
      await page.keyboard.press('Escape');
      await assertClosedWithFocus();
      await page.goBack();
      await page.waitForURL('**/equipment');

      for (const [label, route] of [['Overview', 'overview'], ['Work', 'work'], ['Checklists', 'checklists']]) {
        const link = bar.getByRole('link', { name: label, exact: true });
        await tap(link);
        await page.waitForURL(url => url.pathname === `/${route}`);
        await assertCurrent(link);
      }
      await tap(account);
      const accountDialog = page.getByRole('dialog', { name: 'Workspace and account', exact: true });
      await accountDialog.waitFor();
      await waitForDialog();
      await assertEdgeToEdge(accountDialog, 'Workspace and account', width);
      const accountDialogBounds = await accountDialog.boundingBox();
      const workspaceOption = accountDialog.locator(`[data-workspace-id="${workspaceId}"]`);
      await workspaceOption.waitFor();
      if (await workspaceOption.getAttribute('aria-pressed') !== 'true') throw new Error('Current workspace is not marked as selected');
      const workspaceOptionBounds = await workspaceOption.boundingBox();
      if (!workspaceOptionBounds || workspaceOptionBounds.width < accountDialogBounds.width - 48) throw new Error('Workspace option does not use the available dialog width');
      await accountDialog.getByRole('button', { name: 'Close', exact: true }).click();
      await accountDialog.waitFor({ state: 'hidden' });
      await account.and(page.locator(':focus')).waitFor();
      await account.press('Enter');
      await accountDialog.waitFor();
      await accountDialog.getByRole('link', { name: 'Settings', exact: true }).click();
      await page.waitForURL('**/account/settings');
      await accountDialog.waitFor({ state: 'hidden' });
      await page.getByRole('heading', { name: 'Settings', exact: true }).and(page.locator(':focus')).waitFor();
      await bar.locator('[aria-current]').waitFor({ state: 'detached' });
    }

    role = { ...reader, id: 'filter-editor', name: 'Editor', can_update: true };
    await page.goto(`${origin}/equipment`);
    await trigger.click();
    await assertGroup('Work', ['Requests', 'Equipment bookings', 'Venue bookings']);
    await assertGroup('Communications', ['Messages']);
    await assertGroup('People & resources', ['Members', 'Equipment', 'Venues']);

    role = reader;
    await page.goto(`${origin}/requests`);
    await assertCurrent(bar.getByRole('link', { name: 'Work', exact: true }));
    await trigger.click();
    await assertGroup('Work', ['Requests', 'Equipment bookings', 'Venue bookings']);
    await assertGroup('People & resources', ['Equipment', 'Venues']);
    if (await sheet.getByRole('group', { name: 'Communications' }).count()) throw new Error('Communications was exposed without a permitted destination');
    await sheet.getByRole('button', { name: 'Close', exact: true }).click();
    await assertClosedWithFocus();
    await trigger.click();
    await page.setViewportSize({ width: 768, height: 844 });
    await sheet.waitFor({ state: 'hidden' });
    await bar.getByRole('button', { name: 'Production' }).waitFor();
    await page.setViewportSize({ width: 767, height: 844 });
    await trigger.waitFor();
    if (await sheet.isVisible()) throw new Error('More reopened after a breakpoint change');

    await page.setViewportSize({ width: 1440, height: 844 });
    await page.goto(`${origin}/equipment`);
    const rail = page.getByRole('navigation', { name: 'Main navigation', exact: true });
    const productionRail = rail.getByRole('button', { name: 'Production', exact: true });
    const sidebar = page.getByRole('navigation', { name: 'Production navigation', exact: true });
    await productionRail.click();
    await page.waitForURL('**/streams');
    await sidebar.getByRole('link', { name: 'Broadcasts', exact: true }).click();
    await page.waitForURL('**/broadcasts');
    await sidebar.getByRole('button', { name: 'Collapse navigation details', exact: true }).click();
    await productionRail.focus();
    await productionRail.press('ArrowRight');
    const preview = page.getByRole('dialog', { name: 'Production navigation preview', exact: true });
    const pinNavigation = preview.getByRole('button', { name: 'Pin navigation details', exact: true });
    await pinNavigation.focus();
    await pinNavigation.press('Enter');
    await preview.waitFor({ state: 'hidden' });
    if (await sidebar.getByRole('link', { name: 'Broadcasts', exact: true }).getAttribute('aria-current') !== 'page' || new URL(page.url()).pathname !== '/broadcasts') throw new Error('Pinning the desktop preview changed the current Broadcasts destination');
    await page.screenshot({ path: 'output/playwright/console-navigation-production-1440.png' });
  }

  const surfaces = [
    { path: '/requests?view=list&workView=all', title: 'Requests', trigger: 'Filter requests' },
    { path: '/bookings?view=list', title: 'Equipment bookings', trigger: 'Filter bookings' },
    { path: '/equipment', title: 'Equipment', trigger: 'Filter equipment' },
    { path: '/venues?view=list', title: 'Venue bookings', trigger: 'Filter venue bookings' },
    { path: '/streams', title: 'Streams', trigger: 'Filter streams' },
  ];
  const touch = await page.context().newCDPSession(page);
  try {
    for (const theme of ['light', 'dark']) {
    await page.emulateMedia({ colorScheme: theme });
    for (const width of [1440, 390, 320]) {
      await page.setViewportSize({ width, height: 844 });
      for (const surface of surfaces) {
        const label = `${surface.trigger} at ${width}px ${theme}`;
        await page.goto(`${origin}${surface.path}`);
        await page.evaluate(value => { document.documentElement.dataset.theme = value; }, theme);
        await page.getByRole('heading', { name: surface.title, exact: true }).waitFor();
        const trigger = page.getByRole('button', { name: surface.trigger, exact: true });
        await trigger.focus();
        await trigger.press('Enter');
        await waitForDialog();
        const checkbox = page.getByRole('dialog').getByRole('checkbox').first();
        const previous = await checkbox.getAttribute('aria-checked') === 'true';
        const checkboxLabel = checkbox.locator('..').locator(':scope > span').last();
        await checkboxLabel.click();
        await expectControlState(checkbox, `[aria-checked="${!previous}"]`, `${label}: visible checkbox label did not toggle`);
        if (width === 320) {
          const bounds = await checkboxLabel.boundingBox();
          await touch.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: bounds.x + bounds.width / 2, y: bounds.y + bounds.height / 2 }] });
          await touch.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
          await expectControlState(checkbox, `[aria-checked="${previous}"]`, `${label}: touch checkbox label did not toggle`);
          await checkboxLabel.click();
          await expectControlState(checkbox, `[aria-checked="${!previous}"]`, `${label}: visible checkbox label did not toggle again`);
        }
        if (await checkbox.locator('..').locator('label').count()) throw new Error(`${label}: nested label remains`);
        if (width < 768 && (await checkbox.locator('..').boundingBox()).height < 44) throw new Error(`${label}: checkbox target is smaller than 44px`);
        const initialReset = page.getByRole('dialog').getByRole('button', { name: 'Reset', exact: true });
        await initialReset.focus();
        await initialReset.press('Enter');
        await expectControlState(initialReset, ':disabled, [aria-disabled="true"]', `${label}: Reset did not remain available in its inactive state`);
        const visited = await finishWithKeyboard(label);
        if (visited[0] !== 'Done') throw new Error(`${label}: Reset lost its place before Done in the keyboard order: ${visited.join(', ')}`);
        await trigger.click();
        await waitForDialog();
        await page.getByRole('tab', { name: 'Sort', exact: true }).click();
        const reset = page.getByRole('dialog').getByRole('button', { name: 'Reset', exact: true });
        if (['Filter equipment', 'Filter bookings'].includes(surface.trigger) && await reset.isEnabled()) {
          await reset.click();
          await expectControlState(reset, ':disabled, [aria-disabled="true"]', `${label}: Reset did not clear the filters before sorting`);
        }
        const radios = page.getByRole('dialog').getByRole('radio');
        let choice;
        for (const radio of await radios.all()) {
          if (await radio.getAttribute('aria-checked') !== 'true') { choice = radio; break; }
        }
        if (!choice) throw new Error(`${label}: no alternate sort option`);
        await choice.locator('..').locator(':scope > span').last().click();
        await expectControlState(choice, '[aria-checked="true"]', `${label}: visible radio label did not select`);
        if (width < 768 && (await choice.locator('..').boundingBox()).height < 44) throw new Error(`${label}: radio target is smaller than 44px`);
        if (['Filter equipment', 'Filter bookings'].includes(surface.trigger)) {
          await reset.waitFor();
          await reset.click();
          await expectControlState(choice, '[aria-checked="false"]', `${label}: sort-only Reset did not restore default`);
        }
        await finishWithKeyboard(`${label} sort`);
        await trigger.click();
        await waitForDialog();
        await page.getByRole('button', { name: 'Done', exact: true }).click();
        await page.getByRole('button', { name: 'Done', exact: true }).waitFor({ state: 'hidden' });
        await trigger.click();
        await waitForDialog();
        const done = page.getByRole('button', { name: 'Done', exact: true });
        await done.waitFor();
        await page.screenshot({ path: `output/playwright/filter-access-${surface.trigger.replaceAll(' ', '-').toLowerCase()}-${width}-${theme}.png` });
        const bounds = await done.boundingBox();
        if (!bounds || bounds.y < 0 || bounds.y + bounds.height > 844) throw new Error(`${label}: Done is outside the touch viewport`);
        const point = { x: bounds.x + bounds.width / 2, y: bounds.y + bounds.height / 2 };
        await touch.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [point] });
        await touch.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
        await done.waitFor({ state: 'hidden' });
        evidence.push({ surface: label, keyboard: visited, mouse: 'Done closed', touch: 'Done closed' });
      }
    }
    }
    await testNavigation(touch);
  } finally {
    await touch.detach();
    page.off('pageerror', recordError);
  }
  if (pageErrors.length) throw new Error(`Browser exceptions: ${pageErrors.join('; ')}`);
  if (missing.size) throw new Error(`Missing fixtures: ${[...missing].join(', ')}`);
  return { passed: ['five form filters at 1440px, 390px, and 320px in light and dark', 'visible checkbox and radio label activation with 44px phone targets', 'Tab focus stays visible and unclipped', 'keyboard Enter, mouse, and touch Done activation', 'filter and sort tab paths', 'bottom navigation order, routes, touch targets, active state, Search everything entry, full-screen workspace/account dialog, responsive layout and permission-filtered More sheet at 320px and 390px', 'desktop default destination and compact preview pinning preserve the current route'], evidence };
}
