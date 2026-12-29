// Run with Playwright CLI against an isolated loopback Console build.
// Every API call is intercepted; this script performs no live writes.
async (initialPage) => {
  const origin = new URL(initialPage.url()).origin;
  if (!/^http:\/\/127\.0\.0\.1:\d+$/.test(origin)) throw new Error('Use a loopback preview.');
  const now = '2026-11-18T12:00:00Z';
  const workspaceId = 'surface-workspace';
  const user = { id: 'surface-user', email: 'surface@example.test', name: 'Surface', surname: 'Reviewer', emailVerified: true, image: null };
  const role = { id: 'surface-admin', name: 'Admin', can_create: true, can_read: true, can_update: true, can_delete: true, can_manage_roles: true };
  const assignees = [{ ...user, id: 'surface-lerato', name: 'Lerato', surname: 'Mokoena', avatarUrl: null, telegramChatId: null, currentDuty: null, statusMessage: null }, { ...user, id: 'surface-thabo', name: 'Thabo', surname: 'Dlamini', avatarUrl: null, telegramChatId: null, currentDuty: null, statusMessage: null }, { ...user, id: 'surface-nomsa', name: 'Nomsa', surname: 'Mthembu', avatarUrl: null, telegramChatId: null, currentDuty: null, statusMessage: null }];
  const longTitle = 'Z'.repeat(120);
  const longDescription = 'Read the entire description on a phone. '.repeat(12) + 'https://example.test/' + 'd'.repeat(180);
  const longSection = 'A complete section label '.repeat(12);
  const longTask = 'A complete task label '.repeat(12);
  const longFailure = 'https://example.test/retry/' + 'x'.repeat(600);
  const equipment = { id: 'surface-equipment', name: 'Camera'.padEnd(144, 'X'), serialNumber: 'Serial'.padEnd(144, 'Y'), category: 'camera', status: 'available', location: 'Media cupboard', lastActiveDate: now, bookedBy: null, thumbnail: null, updatedAt: now };
  const request = { id: 'surface-request', title: longTitle, status: 'not_started', category: 'video', categoryName: 'Video', createdAt: now, updatedAt: now, dueDate: null, requestedBy: 'Media team', who: 'Volunteers', what: 'Morning service', when: 'Sunday', where: 'Auditorium', why: 'Remote congregation', how: 'Production cameras', flow: '' };
  const checklist = { id: 'surface-checklist', kind: 'instance', name: longTitle, description: longDescription, items: [], sections: [{ id: 'surface-section', name: longSection, items: [{ id: 'surface-task', label: longTask, checked: false }] }], createdAt: now, updatedAt: now };
  const quote = { id: 'surface-quote', text: 'Keep the complete story visible.', attribution: 'A reviewer', imageUrl: null, active: true, createdAt: now, updatedAt: now };
  const stream = { id: 'surface-stream', workspaceId, youtubeBroadcastId: 'broadcast-id', youtubeStreamId: 'stream-id', title: 'A completed service stream', description: 'Past stream', thumbnailUrl: null, privacyStatus: 'public', isForKids: false, scheduledStartTime: '2020-01-01T10:00:00Z', actualStartTime: '2020-01-01T10:00:00Z', actualEndTime: '2020-01-01T11:00:00Z', streamStatus: 'complete', streamUrl: null, streamKey: null, ingestionUrl: null, categoryId: null, tags: [], latencyPreference: 'normal', enableDvr: true, enableEmbed: true, enableAutoStart: false, enableAutoStop: false, playlistId: null, createdBy: user.id, createdAt: now, updatedAt: now };
  const meeting = { id: 'surface-meeting', workspaceId, zoomMeetingId: 123456789, topic: 'A completed team meeting', description: '', meetingType: 'scheduled', startTime: '2020-01-01T10:00:00Z', duration: 60, timezone: 'Africa/Johannesburg', joinUrl: null, password: null, recurrenceType: 'none', recurrenceInterval: null, recurrenceDays: null, waitingRoom: true, muteOnEntry: true, continuousChat: false, createdBy: user.id, createdAt: now, updatedAt: now };
  const occurrence = { id: 'surface-occurrence', workspace_id: workspaceId, schedule_id: 'surface-schedule', occurrence_on: now, send_on: now, post_role: 'primary', parent_occurrence_id: null, legacy_closed: true, message_type: 'announcement', body: 'A team announcement', attendee_ids: [], attendance_groups: [], state: 'sent', revision: 1, synced_revision: 1, telegram_message_id: 1, last_sync_error: null };
  const snapshot = { workspaceTimezone: 'Africa/Johannesburg', schedules: [], occurrences: [occurrence], memberTypes: [], members: [], groups: [] };
  const empty = new Set(['requests.listArchived', 'bookings.list', 'venues.list', 'venues.listEvents', 'venueBookings.list', 'overview.scheduledMessages', 'users.withRoles', 'users.invitations', 'users.memberTypes', 'users.availableRoles', 'broadcasts.list', 'telegram.listGroups', 'notification-settings.templates', 'notification-settings.telegramGroups']);
  const errors = [];
  const missing = new Set();
  const evidence = [];
  // Earlier checks can leave a fake clock on the shared page, which would overwrite the times of the touches below.
  const context = await initialPage.context().browser().newContext();
  const page = await context.newPage();
  page.on('pageerror', error => errors.push(error.message));
  page.on('dialog', dialog => dialog.accept());
  await page.route('**/api/**', async route => {
    const path = new URL(route.request().url()).pathname;
    if (path === '/api/auth/get-session') return route.fulfill({ json: { session: { id: 'surface-session', userId: user.id, expiresAt: '2099-01-01T00:00:00Z' }, user } });
    if (!path.startsWith('/api/platform/')) { missing.add(path); return route.fulfill({ status: 404, json: { error: { code: 'fixture_missing', message: path } } }); }
    const { operation } = route.request().postDataJSON();
    const key = `${path.split('/').pop()}.${operation}`;
    let json;
    if (key === 'users.getProfile') json = { ...user, avatarUrl: null, telegramChatId: null, currentDuty: null, statusMessage: null };
    else if (key === 'users.getPreferences') json = { defaultCalendarView: 'week', overviewItemKinds: ['request'] };
    else if (key === 'users.requestAssignees' || key === 'users.all') json = assignees;
    else if (key === 'workspaces.directory') json = { workspaces: [{ id: workspaceId, name: 'Surface checks', slug: 'surface-checks', description: null }], memberships: [{ workspaceId, userId: user.id, role }] };
    else if (key === 'dailyQuotes.getDaily') json = { quote: null, date: '2026-11-18', timezone: 'Africa/Johannesburg', overridden: false };
    else if (key === 'dailyQuotes.list') json = [quote];
    else if (key === 'equipment.list') json = [equipment];
    else if (key === 'equipment.getById') json = equipment;
    else if (key === 'requests.list') json = [request];
    else if (key === 'requests.listAssignees') json = { [request.id]: assignees };
    else if (key === 'requests.getById') json = request;
    else if (key === 'requests.save') return route.fulfill({ status: 503, json: { error: { code: 'unavailable', message: longFailure } } });
    else if (key === 'requests.listCategories') json = [{ id: 'video', key: 'video', name: 'Video', description: null, active: true }];
    else if (key === 'checklists.list') json = [checklist];
    else if (key === 'checklists.getById') json = checklist;
    else if (key === 'users.checklistAssignees') json = { members: [], items: {} };
    else if (key === 'notification-settings.get') json = { workspaceId, timezone: 'Africa/Johannesburg', dateFormat: 'day-month-year-time', autoArchiveCompletedRequestsDays: 7, autoArchiveReturnedBookingsDays: 7 };
    else if (key === 'streams.getYouTubeConnection' || key === 'streams.getZoomConnection') json = null;
    else if (key === 'streams.list') json = [stream];
    else if (key === 'streams.get') json = stream;
    else if (key === 'streams.listZoomMeetings') json = [meeting];
    else if (key === 'streams.listProviderCreateAttempts') json = [];
    else if (key === 'streams.getZoomMeeting') json = meeting;
    else if (key === 'telegram.scheduled.snapshot') json = snapshot;
    else if (key === 'discussion.listComments' || key === 'discussion.listActivity') return route.fulfill({ status: 503, json: { error: { code: 'unavailable', message: 'Discussion service is temporarily unavailable.' } } });
    else if (empty.has(key)) json = [];
    else { missing.add(key); return route.fulfill({ status: 500, json: { error: { code: 'fixture_missing', message: key } } }); }
    return route.fulfill({ json });
  });

  async function go(path, theme) {
    await page.goto(origin + path);
    await page.locator('h1').first().waitFor();
    await verifySystemTheme(theme);
  }

  async function verifySystemTheme(theme) {
    await page.waitForFunction(value => {
      const dark = window.matchMedia('(prefers-color-scheme: dark)').matches;
      const style = getComputedStyle(document.documentElement);
      return dark === (value === 'dark') && document.documentElement.dataset.theme === value &&
        style.backgroundColor === (dark ? 'rgb(23, 23, 23)' : 'rgb(255, 255, 255)');
    }, theme);
  }

  async function assertHitTarget(control, label) {
    await control.scrollIntoViewIfNeeded();
    const result = await control.evaluate(element => {
      const box = element.getBoundingClientRect();
      const target = document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2);
      return { left: box.left, right: box.right, top: box.top, bottom: box.bottom, width: innerWidth, height: innerHeight, hit: target === element || element.contains(target) };
    });
    if (!result.hit || result.left < 0 || result.right > result.width + 1 || result.top < 0 || result.bottom > result.height + 1) throw new Error(`${label}: clipped or blocked: ${JSON.stringify(result)}`);
    return result;
  }

  async function assertReadable(control, label) {
    const result = await control.evaluate(element => {
      const box = element.getBoundingClientRect();
      const style = getComputedStyle(element);
      return { left: box.left, right: box.right, width: innerWidth, scrollWidth: element.scrollWidth, clientWidth: element.clientWidth, whiteSpace: style.whiteSpace, textOverflow: style.textOverflow };
    });
    if (result.left < 0 || result.right > result.width + 1 || result.scrollWidth > result.clientWidth + 1 || result.whiteSpace === 'nowrap' || result.textOverflow === 'ellipsis') throw new Error(`${label}: full text is unavailable: ${JSON.stringify(result)}`);
  }

  async function assertEscapeReturns(opener, label) {
    await opener.focus();
    await opener.press('Enter');
    const dialog = page.getByRole('dialog');
    await dialog.waitFor();
    await page.keyboard.press('Escape');
    await dialog.waitFor({ state: 'hidden' });
    await page.waitForFunction(() => document.activeElement !== document.body);
    if (!await opener.evaluate(element => document.activeElement === element)) throw new Error(`${label}: Escape lost opener focus`);
  }

  async function waitForOverlayAnimation(overlay) {
    await overlay.waitFor();
    await overlay.evaluate(async element => {
      await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
      await Promise.all(element.getAnimations({ subtree: true }).map(animation => animation.finished.catch(() => undefined)));
    });
  }

  async function verifyAssigneeProperty(width, theme) {
    const control = page.getByRole('button', { name: 'Assign request members', exact: true });
    await control.getByText('3 assignees', { exact: true }).waitFor();
    const label = `Assignee property ${width} ${theme}`;
    await assertHitTarget(control, label);
    const axis = await control.evaluate(element => {
      const value = element.closest('[data-ui-property-value]');
      const content = element.querySelector('.label-sm');
      const count = content.lastElementChild;
      const { left, right, top, bottom } = content.getBoundingClientRect();
      const button = element.getBoundingClientRect();
      const style = getComputedStyle(element);
      const caption = value.previousElementSibling.querySelector('p').getBoundingClientRect();
      return {
        marked: element.hasAttribute('data-ui-property-control'),
        startsAtValue: Math.abs(left - value.getBoundingClientRect().left) <= 1,
        fitsHorizontally: right <= button.right + 1 && count.scrollWidth <= count.clientWidth + 1,
        fitsVertically: top >= button.top + parseFloat(style.paddingTop) - 1 && bottom <= button.bottom - parseFloat(style.paddingBottom) + 1,
        centerOffset: Math.abs((top + bottom - caption.top - caption.bottom) / 2),
      };
    });
    if (!axis.marked || !axis.startsAtValue || !axis.fitsHorizontally || !axis.fitsVertically || axis.centerOffset > 4) throw new Error(`${label}: misplaced or clipped compact control: ${JSON.stringify(axis)}`);

    await control.press('Enter');
    const search = page.getByRole('textbox', { name: 'Search members', exact: true });
    const picker = page.getByRole('dialog').filter({ has: search });
    await search.click({ trial: true });
    const bounds = await picker.boundingBox();
    if (!bounds || bounds.x < 0 || bounds.y < 0 || bounds.x + bounds.width > width + 1 || bounds.y + bounds.height > page.viewportSize().height + 1) throw new Error(`${label}: picker clips at the window edge: ${JSON.stringify(bounds)}`);
    for (const member of assignees) {
      const name = picker.getByRole('listitem').getByText(`${member.name} ${member.surname}`, { exact: true });
      await name.waitFor();
      const textFits = await name.evaluate(element => element.scrollWidth <= element.clientWidth + 1);
      if (!textFits) throw new Error(`${label}: assigned name clips in the picker`);
    }
    await page.keyboard.press('Escape');
    await picker.waitFor({ state: 'hidden' });
    if (!await control.evaluate(element => document.activeElement === element)) throw new Error(`${label}: Escape lost opener focus`);
  }

  // Positions are only final once the entrance animations have finished.
  async function settleMotion() {
    await page.evaluate(() => Promise.all(document.getAnimations().filter(animation => Number.isFinite(animation.effect?.getComputedTiming().endTime)).map(animation => animation.finished.catch(() => undefined))));
  }

  async function verifyEquipmentSplit() {
    const ratioKey = 'moc.split-panel.equipment-details';
    const navigationKey = 'moc.sidebar.width';
    const stored = await page.evaluate(keys => keys.map(key => [key, localStorage.getItem(key)]), [ratioKey, navigationKey]);
    await page.evaluate(([ratio, navigation]) => {
      localStorage.setItem(ratio, '0.62');
      localStorage.setItem(navigation, '256');
    }, [ratioKey, navigationKey]);

    try {
      for (const collapse of [false, true]) {
        await page.setViewportSize({ width: 1440, height: 850 });
        await go('/equipment', 'light');
        if (collapse) {
          await page.getByRole('button', { name: 'Collapse navigation details', exact: true }).click();
          await page.waitForFunction(() => document.querySelector('#secondary-navigation')?.getBoundingClientRect().width === 0);
        }
        const opener = page.getByRole('button', { name: new RegExp(`^${equipment.name}`) });
        const detail = page.getByRole('region', { name: 'Equipment details', exact: true });
        const handle = page.getByRole('separator', { name: 'Resize list and detail panels', exact: true });
        const location = detail.getByRole('textbox', { name: 'Equipment location', exact: true });
        const title = detail.getByText(equipment.name, { exact: true });
        const serial = title.locator('..').getByText(equipment.serialNumber, { exact: true });
        const discard = detail.getByRole('button', { name: 'Discard', exact: true });
        const close = detail.getByRole('button', { name: 'Close equipment', exact: true });
        await opener.press('Enter');
        await handle.waitFor();
        await location.fill('Unsubmitted studio location');
        const wideRatio = await handle.getAttribute('aria-valuenow');

        for (const width of [768, 991, 992, 1024, 1060, 1440]) {
          const label = `Equipment ${width} ${collapse ? 'collapsed' : 'expanded'}`;
          await page.setViewportSize({ width, height: 850 });
          const expectedSplit = collapse ? width >= 991 : width >= 1060;
          await handle.waitFor({ state: expectedSplit ? 'visible' : 'hidden' });
          await settleMotion();
          const bounds = await detail.evaluate(element => {
            const { left, right } = element.getBoundingClientRect();
            const parent = element.parentElement.getBoundingClientRect();
            const separator = element.parentElement.querySelector(':scope > [role="separator"]');
            const values = ['aria-valuemin', 'aria-valuenow', 'aria-valuemax'].map(attribute => Number(separator?.getAttribute(attribute) ?? NaN));
            return { left, right, parentLeft: parent.left, parentRight: parent.right, values };
          });
          const [minimum, value, maximum] = bounds.values;
          const fits = Math.abs(bounds.right - bounds.parentRight) <= 1 && (expectedSplit || Math.abs(bounds.left - bounds.parentLeft) <= 1);
          if (!fits || (expectedSplit && !(minimum <= value && value <= maximum))) throw new Error(`${label}: invalid split geometry ${JSON.stringify(bounds)}`);
          if (!await location.evaluate(element => element === document.activeElement) || await location.inputValue() !== 'Unsubmitted studio location') throw new Error(`${label}: responsive layout lost the focused draft`);
          await assertHitTarget(detail.getByRole('button', { name: 'Save', exact: true }), `${label} Save`);
          await assertReadable(title, `${label} model`);
          await assertReadable(serial, `${label} serial`);
          evidence.push({ width, navigation: collapse ? 'collapsed' : 'expanded', split: expectedSplit, result: 'PASS' });
        }

        if (await handle.getAttribute('aria-valuenow') !== wideRatio || await page.evaluate(key => localStorage.getItem(key), ratioKey) !== '0.62') throw new Error('Narrow widths rewrote the preferred split');
        if (!collapse) {
          await handle.press('Home');
          if (await handle.getAttribute('aria-valuenow') !== await handle.getAttribute('aria-valuemin')) throw new Error('Home did not reach the minimum split');
          await handle.press('End');
          const maximum = Number(await handle.getAttribute('aria-valuemax'));
          if (Number(await handle.getAttribute('aria-valuenow')) !== maximum) throw new Error('End did not reach the maximum split');
          await handle.press('ArrowLeft');
          const keyboardRatio = Number(await handle.getAttribute('aria-valuenow'));
          if (Math.abs(maximum - keyboardRatio - 2) > 1) throw new Error('ArrowLeft did not resize from the displayed split');
          const divider = await handle.boundingBox();
          await page.mouse.move(divider.x + divider.width / 2, divider.y + 30);
          await page.mouse.down();
          await page.mouse.move(divider.x - 80, divider.y + 30, { steps: 4 });
          await page.mouse.up();
          if (Number(await handle.getAttribute('aria-valuenow')) >= keyboardRatio) throw new Error('Dragging did not resize the split');
          await page.setViewportSize({ width: 992, height: 850 });
          await handle.waitFor({ state: 'hidden' });
          await page.screenshot({ path: 'output/playwright/shared-equipment-detail-992.png' });
          await page.evaluate(key => localStorage.setItem(key, '0.62'), ratioKey);
        }
        await discard.press('Enter');
        await assertHitTarget(detail.getByRole('button', { name: 'Delete equipment', exact: true }), 'Equipment Delete');
        if (!collapse) await page.screenshot({ path: 'output/playwright/shared-equipment-delete-992.png' });
        await close.press('Enter');
        await detail.waitFor({ state: 'hidden' });
        if (!await opener.evaluate(element => element === document.activeElement)) throw new Error('Closing Equipment details did not restore opener focus');
        if (!collapse) {
          await opener.press('Enter');
          await close.press('Enter');
          await detail.waitFor({ state: 'hidden' });
          if (!await opener.evaluate(element => element === document.activeElement)) throw new Error('Opening and closing the single panel lost opener focus');
        }
      }
    } finally {
      await page.evaluate(entries => {
        for (const [key, value] of entries) {
          if (value === null) localStorage.removeItem(key);
          else localStorage.setItem(key, value);
        }
      }, stored);
    }
  }

  // Real touches, because a sheet answers to the speed and the path of a finger.
  async function verifySheetTouch() {
    await page.setViewportSize({ width: 390, height: 844 });
    const cdp = await page.context().newCDPSession(page);
    const frame = 0.016;
    let time = 0;
    async function touch(type, y) {
      time += frame;
      await cdp.send('Input.dispatchTouchEvent', { type, timestamp: time, touchPoints: type === 'touchEnd' ? [] : [{ x: 195, y }] });
    }
    async function pull(sheet, steps) {
      let y = (await sheet.boundingBox()).y + 12;
      time = Date.now() / 1000;
      await touch('touchStart', y);
      for (const [count, distance] of steps) for (let index = 0; index < count; index += 1) await touch('touchMove', y += distance);
      await touch('touchEnd');
    }
    function watchTop(sheet) {
      return sheet.evaluate(element => new Promise(resolve => {
        const tops = [];
        function record() {
          if (!element.isConnected) { resolve(tops); return; }
          tops.push(Math.round(element.getBoundingClientRect().top));
          requestAnimationFrame(record);
        }
        record();
      }));
    }

    try {
      await cdp.send('Emulation.setTouchEmulationEnabled', { enabled: true });
      for (const [path, opener, name] of [
        ['/streams/stream/surface-stream', 'More stream actions', 'Stream actions'],
        ['/daily-quotes', 'Add quote', 'Add quote'],
      ]) {
        await go(path, 'light');
        const trigger = page.getByRole('button', { name: opener, exact: true });
        const sheet = page.getByRole('dialog', { name, exact: true });
        await trigger.click();
        await waitForOverlayAnimation(sheet);
        const { y: rest, height } = await sheet.boundingBox();
        // Both stay under half the height, where distance alone would close it.
        const nudge = height * 0.3;
        const flick = height * 0.46 - 20;
        await pull(sheet, [[60, nudge / 60]]);
        await settleMotion();
        if (!await sheet.isVisible() || Math.abs((await sheet.boundingBox()).y - rest) > 1) throw new Error(`${name}: a slow nudge did not return the sheet`);
        const leaving = watchTop(sheet);
        await pull(sheet, [[40, 0.5], [3, flick / 3]]);
        await sheet.waitFor({ state: 'detached', timeout: 3000 }).catch(() => { throw new Error(`${name}: a short flick did not close the sheet`); });
        const tops = await leaving;
        if (new Set(tops.filter(top => top > rest + 100)).size < 3) throw new Error(`${name}: the sheet vanished instead of sliding away: ${tops.join(' ')}`);
      }
    } finally {
      await cdp.send('Emulation.setTouchEmulationEnabled', { enabled: false });
      await cdp.detach();
    }
  }

  for (const theme of ['light', 'dark']) {
    await page.emulateMedia({ colorScheme: theme });
    for (const width of [1440, 390, 320]) {
      await page.setViewportSize({ width, height: 844 });
      await go('/requests/surface-request', theme);
      const requestHeading = page.getByRole('heading', { level: 1, name: longTitle, exact: true });
      await requestHeading.waitFor();
      const title = page.getByRole('button', { name: 'Edit Request title', exact: true });
      await assertReadable(title, `Request title ${width} ${theme}`);
      await title.focus();
      await title.press('Enter');
      const editor = page.getByRole('textbox', { name: 'Request title', exact: true });
      await editor.waitFor();
      await requestHeading.waitFor();
      await editor.press('Escape');
      if (!await title.evaluate(element => element === document.activeElement)) throw new Error('Request title editor did not restore keyboard focus');
      await verifyAssigneeProperty(width, theme);
      const nativeSchemes = await page.locator('input[type="date"],input[type="time"]').evaluateAll(inputs => inputs.map(input => getComputedStyle(input).colorScheme));
      if (!nativeSchemes.length || nativeSchemes.some(scheme => theme === 'dark' ? !scheme.includes('dark') : scheme !== 'normal' && !scheme.includes('light'))) throw new Error(`Native date/time scheme ${width} ${theme}: ${nativeSchemes.join(', ')}`);
      await page.getByRole('textbox', { name: 'Requested by', exact: true }).fill('A changed requester');
      const topbar = page.locator('header').filter({ has: page.locator('[data-topbar-actions]') });
      const actions = topbar.getByRole('button');
      for (const action of await actions.all()) {
        await assertHitTarget(action, `Request topbar ${width} ${theme}`);
        const box = await action.boundingBox();
        if (width < 768 && (box.width < 44 || box.height < 44)) throw new Error(`Request topbar target below44px ${width} ${theme}: ${JSON.stringify(box)}`);
      }
      await page.getByRole('button', { name: 'Save', exact: true }).click();
      const alert = page.getByRole('alert').filter({ hasText: longFailure });
      await alert.waitFor();
      await assertReadable(alert, `Alert long URL ${width} ${theme}`);
      await alert.scrollIntoViewIfNeeded();
      await page.screenshot({ path: `output/playwright/shared-request-${theme}-${width}.png` });
      await page.getByRole('button', { name: 'Discard', exact: true }).click();

      await go('/checklists/surface-checklist', theme);
      await page.getByRole('heading', { level: 1, name: longTitle, exact: true }).waitFor();
      await page.getByRole('button', { name: 'Edit Checklist name', exact: true }).waitFor();
      for (const label of [longTitle, longDescription, longSection, longTask]) {
        const text = page.getByText(label, { exact: true }).first();
        await text.waitFor();
        await assertReadable(text, `Checklist text ${width} ${theme}`);
      }
      await page.screenshot({ path: `output/playwright/shared-checklist-${theme}-${width}.png` });

      await go('/daily-quotes', theme);
      await assertEscapeReturns(page.getByRole('button', { name: 'Add quote', exact: true }), `Add quote ${width} ${theme}`);
      await assertEscapeReturns(page.getByRole('button', { name: `Edit quote: ${quote.text}`, exact: true }), `Edit quote ${width} ${theme}`);
      await page.screenshot({ path: `output/playwright/shared-quotes-${theme}-${width}.png` });

      for (const kind of ['stream', 'meeting']) {
        await go(`/streams/${kind}/surface-${kind}`, theme);
        const recordName = kind === 'stream' ? stream.title : meeting.topic;
        const menuLabel = `More ${kind} actions`;
        const remoteDeleteLabel = kind === 'stream' ? 'Delete YouTube broadcast' : 'Delete Zoom meeting';
        const remoteDeleteTitle = kind === 'stream' ? 'Delete YouTube broadcast?' : 'Delete Zoom meeting?';
        const remoteDeleteDescription = kind === 'stream'
          ? `This permanently deletes “${recordName}” from YouTube and removes its local MOC Console record. This action cannot be undone.`
          : `This deletes “${recordName}” from Zoom and removes its local MOC Console record. This action cannot be undone.`;
        const remoteDeleteConfirm = kind === 'stream' ? 'Delete broadcast' : 'Delete meeting';
        const confirmationTitle = kind === 'stream' ? 'Remove local stream record?' : 'Remove local meeting record?';
        const confirmationDescription = kind === 'stream'
          ? `This removes only “${recordName}” from MOC Console. The YouTube broadcast will remain on YouTube.`
          : `This removes only “${recordName}” from MOC Console. The Zoom meeting will remain in Zoom.`;
        const actionsTrigger = page.getByRole('button', { name: `More ${kind} actions`, exact: true });
        await assertHitTarget(actionsTrigger, `${kind} actions ${width} ${theme}`);
        await actionsTrigger.focus();
        await actionsTrigger.press('Enter');
        const actionMenu = page.getByRole('menu', { name: menuLabel, exact: true });
        const actionDialogName = `${kind === 'stream' ? 'Stream' : 'Meeting'} actions`;
        if (width < 768) await waitForOverlayAnimation(page.getByRole('dialog', { name: actionDialogName, exact: true }));
        const remoteDelete = actionMenu.getByRole('menuitem', { name: remoteDeleteLabel, exact: true });
        await remoteDelete.waitFor();
        await remoteDelete.focus();
        await remoteDelete.press('Enter');
        const remoteConfirmation = page.getByRole('alertdialog');
        await remoteConfirmation.getByText(remoteDeleteTitle, { exact: true }).waitFor();
        await remoteConfirmation.getByText(remoteDeleteDescription, { exact: true }).waitFor();
        await remoteConfirmation.getByRole('button', { name: remoteDeleteConfirm, exact: true }).waitFor();
        await page.keyboard.press('Escape');
        await remoteConfirmation.waitFor({ state: 'hidden' });
        await actionsTrigger.focus();
        await actionsTrigger.press('Enter');
        if (width < 768) await waitForOverlayAnimation(page.getByRole('dialog', { name: actionDialogName, exact: true }));
        await actionMenu.waitFor();
        const remove = actionMenu.getByRole('menuitem', { name: 'Remove local Console record', exact: true });
        await assertHitTarget(remove, `${kind} local removal ${width} ${theme}`);
        await remove.focus();
        await remove.press('Enter');
        const confirmation = page.getByRole('alertdialog');
        await confirmation.getByText(confirmationTitle, { exact: true }).waitFor();
        await confirmation.getByText(confirmationDescription, { exact: true }).waitFor();
        await page.keyboard.press('Escape');
        await confirmation.waitFor({ state: 'hidden' });
      }

      await go('/scheduled-messages?occurrence=surface-occurrence', theme);
      const dialog = page.getByRole('dialog', { name: 'A team announcement', exact: true });
      await dialog.waitFor();
      for (const tab of ['Activity', 'Comments']) {
        await dialog.getByRole('tab', { name: tab, exact: true }).click();
        await dialog.getByRole('heading', { name: `Couldn't load ${tab.toLowerCase()}`, exact: true }).waitFor();
        if (await dialog.getByRole('button', { name: 'Retry', exact: true }).count() !== 1) throw new Error(`${tab}: initial failure has duplicate retry actions`);
        if (await page.getByRole('region', { name: 'Notifications' }).getByRole('button', { name: 'Retry', exact: true }).count()) throw new Error(`${tab}: initial error leaked into a footer-covering notification`);
        await assertHitTarget(dialog.getByRole('button', { name: 'Close', exact: true }), `${tab} Close ${width} ${theme}`);
      }
      await page.screenshot({ path: `output/playwright/shared-discussion-${theme}-${width}.png` });
      await dialog.getByRole('button', { name: 'Close', exact: true }).click();
      await dialog.waitFor({ state: 'hidden' });
      evidence.push({ theme, width, result: 'PASS' });
    }
  }
  await page.emulateMedia({ colorScheme: 'light' });
  await verifySheetTouch();
  await verifyEquipmentSplit();
  await verifySystemTheme('light');
  await page.emulateMedia({ colorScheme: 'dark' });
  await verifySystemTheme('dark');
  if (errors.length) throw new Error(`Browser exceptions: ${errors.join('; ')}`);
  if (missing.size) throw new Error(`Missing API fixtures: ${[...missing].join(', ')}`);
  await context.close();
  return { evidence, missing: [...missing] };
}
