// Run against an isolated loopback Console preview; every API call is intercepted.
async (entryPage) => {
  const origin = new URL(entryPage.url()).origin;
  if (!/^http:\/\/127\.0\.0\.1:\d+$/.test(origin)) throw new Error('Use an isolated loopback Console preview.');
  const context = await entryPage.context().browser().newContext();
  try {
    const page = await context.newPage();
    const user = { id: 'scheduled-browser-editor', email: 'scheduled@example.test', name: 'Scheduled', surname: 'Editor', emailVerified: true, image: null };
    const workspace = 'scheduled-browser-workspace';
    const role = { id: 'scheduled-admin', name: 'Admin', can_create: true, can_read: true, can_update: true, can_delete: true, can_manage_roles: true };
    const members = Array.from({ length: 40 }, (_, index) => ({ id: `roster-${index}`, name: `Participant ${index} ${'Volunteer '.repeat(6)}`.trim(), memberTypeId: 'members' }));
    const key = '40000000-0000-4000-8000-000000000001';
    const draft = { idempotencyKey: key, messageType: 'attendance', body: `<p>${'Welcome '.repeat(250)}</p>`, attendanceGroups: [], attendeeIds: members.map(member => member.id), memberSearch: '', groupChatId: '-10001', threadId: '', sendMode: 'now', startsOn: '2026-11-19T10:00', frequency: 'once', untilOn: '', followUpAmount: '24', followUpUnit: 'hours' };
    const storageKey = `moc-scheduled-message-attempt:${user.id}:${workspace}`;
    const snapshot = { workspaceTimezone: 'Africa/Johannesburg', schedules: [], occurrences: [], memberTypes: [{ id: 'members', name: 'Members', is_default: true }], groups: [{ chat_id: '-10001', title: 'Production team', telegram_group_topics: [] }], members };
    let destinationCatalog = snapshot.groups;
    const writes = [];
    const missing = new Set();
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    page.on('dialog', async dialog => {
      if (dialog.type() === 'beforeunload') {
        await dialog.accept();
        return;
      }
      errors.push(`Unexpected ${dialog.type()} dialog: ${dialog.message()}`);
      await dialog.dismiss();
    });
    await page.route('**/api/**', async route => {
      const path = new URL(route.request().url()).pathname;
      if (path === '/api/auth/get-session') return route.fulfill({ json: { session: { id: 'scheduled-session', userId: user.id, expiresAt: '2099-01-01T00:00:00Z' }, user } });
      if (!path.startsWith('/api/platform/')) { missing.add(path);return route.fulfill({ status: 500, json: { error: { code: 'fixture_missing', message: path } } }); }
      const { operation, input } = route.request().postDataJSON();
      const operationKey = `${path.split('/').pop()}.${operation}`;
      let json;
      if (operationKey === 'users.getProfile') json = { ...user, avatarUrl: null, telegramChatId: null, currentDuty: null, statusMessage: null };
      else if (operationKey === 'users.getPreferences') json = { defaultCalendarView: 'week', overviewItemKinds: ['request','equipment','venue','stream','message'] };
      else if (operationKey === 'workspaces.directory') json = { workspaces: [{ id: workspace, name: 'Scheduled team', slug: 'scheduled-team', description: null }], memberships: [{ workspaceId: workspace, userId: user.id, role }] };
      else if (operationKey === 'telegram.scheduled.snapshot') json = { ...snapshot, groups: destinationCatalog };
      else if (operationKey === 'telegram.scheduled.mutate') {
        if (input.op !== 'schedule.create') throw new Error(`Unexpected scheduled mutation ${input.op}`);
        writes.push(input.data);
        if (writes.length === 1) return route.fulfill({ status: 503, json: { error: { code: 'unavailable', message: 'Could not confirm readback. Retry this message.' } } });
        json = snapshot;
      } else if (operationKey === 'notification-settings.get') json = { workspaceId: workspace, timezone: 'Africa/Johannesburg', dateFormat: 'day-month-year-time', autoArchiveCompletedRequestsDays: 7, autoArchiveReturnedBookingsDays: 7 };
      else if (operationKey === 'dailyQuotes.getDaily') json = { quote: null, date: '2026-11-18', timezone: 'Africa/Johannesburg', overridden: false };
      else if (['requests.listCategories','notification-settings.templates','overview.scheduledMessages','users.availableRoles','users.all','users.withRoles','users.memberTypes','requests.listAssignedIds', 'requests.listAssignees', 'requests.list', 'bookings.list', 'venueBookings.list'].includes(operationKey)) json = [];
      else { missing.add(operationKey);return route.fulfill({ status: 500, json: { error: { code: 'fixture_missing', message: operationKey } } }); }
      return route.fulfill({ json });
    });
    await page.goto(`${origin}/scheduled-messages/new`, { waitUntil: 'domcontentloaded' });
    await page.evaluate(workspace => {
      localStorage.setItem('currentWorkspaceId', workspace);
    }, workspace);
    await page.goto(`${origin}/scheduled-messages`, { waitUntil: 'domcontentloaded' });
    await page.getByRole('heading', { name: 'Messages', exact: true }).waitFor();
    const primaryAction = page.getByRole('link', { name: 'New message', exact: true });
    const messagesHeading = page.getByRole('heading', { name: 'Messages', exact: true });
    for (const width of [320, 390]) {
      await page.setViewportSize({ width, height: 844 });
      if (await primaryAction.count() !== 1) throw new Error('Upcoming empty state duplicates the New message action');
      if (await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)) throw new Error(`Messages list overflows the ${width}px portrait viewport`);
      const headingBounds = await messagesHeading.boundingBox();
      const actionBounds = await primaryAction.boundingBox();
      if (!headingBounds || !actionBounds || Math.abs((headingBounds.y + headingBounds.height / 2) - (actionBounds.y + actionBounds.height / 2)) > 4 || headingBounds.x + headingBounds.width > actionBounds.x) throw new Error(`Messages header wraps before its actions at ${width}px`);
      await page.screenshot({ path: `output/playwright/scheduled-messages-empty-${width}.png` });
    }
    await page.setViewportSize({ width: 390, height: 844 });
    await page.getByRole('button', { name: 'More message actions', exact: true }).click();
    const mobileActionsPanel = page.getByRole('dialog', { name: 'Actions', exact: true });
    await mobileActionsPanel.waitFor();
    await page.getByRole('menuitem', { name: 'Refresh messages', exact: true }).waitFor();
    await page.getByRole('menuitem', { name: 'Sync Telegram commands', exact: true }).waitFor();
    await page.waitForTimeout(250);
    const mobileActionsBounds = await mobileActionsPanel.boundingBox();
    if (!mobileActionsBounds || mobileActionsBounds.width < 300 || mobileActionsBounds.y >= 844) throw new Error('Mobile secondary actions sheet is not visible in the viewport');
    await page.screenshot({ path: 'output/playwright/scheduled-messages-actions-390.png' });
    await page.keyboard.press('Escape');
    for (const width of [1440, 390]) {
      await page.setViewportSize({ width, height: 900 });
      await page.evaluate(({ storageKey, draft }) => {
        sessionStorage.setItem(storageKey, JSON.stringify({ ...draft, groupChatId: '-10099', body: '<p>Retained service message</p>', attendeeIds: draft.attendeeIds.slice(0, 2) }));
      }, { storageKey, draft });
      if (width === 1440) {
        destinationCatalog = [...snapshot.groups, { chat_id: '-10099', title: 'Retired team', telegram_group_topics: [] }];
        await page.goto(`${origin}/scheduled-messages`, { waitUntil: 'domcontentloaded' });
        const openComposer = page.locator('header').getByRole('link', { name: 'New message', exact: true });
        await openComposer.waitFor();
        destinationCatalog = snapshot.groups;
        await openComposer.click();
      } else {
        await page.goto(`${origin}/scheduled-messages/new`, { waitUntil: 'domcontentloaded' });
      }
      const destination = page.getByRole('combobox', { name: 'Telegram group or topic', exact: true });
      const review = page.getByRole('button', { name: 'Review send', exact: true });
      await destination.waitFor();
      await page.waitForFunction(() => document.activeElement?.getAttribute('aria-label') === 'Telegram group or topic');
      const associatedError = await destination.evaluate(control => {
        const error = document.getElementById(control.getAttribute('aria-describedby') ?? '');
        return control.labels[0]?.htmlFor === control.id && control.getAttribute('aria-invalid') === 'true' && error?.textContent;
      });
      if (!associatedError?.includes('no longer available') || !await review.isDisabled()) throw new Error('Retired destination did not expose a field error and block review');
      await destination.press('ArrowDown');
      await page.getByRole('option', { name: 'Production team', exact: true }).waitFor();
      await page.waitForFunction(() => document.activeElement?.getAttribute('role') === 'option' && document.activeElement.textContent.trim() === 'Production team');
      await page.keyboard.press('Enter');
      await review.and(page.locator(':enabled')).waitFor();
      if (await destination.getAttribute('aria-invalid') === 'true' || await destination.getAttribute('aria-describedby')) throw new Error('Selecting a replacement kept the retired destination error');
      if (await page.getByRole('textbox', { name: 'Message body', exact: true }).innerText() !== 'Retained service message') throw new Error('Selecting a replacement lost the drafted message');
      await review.press('Enter');
      const confirmation = page.getByRole('alertdialog', { name: 'Send this message now?', exact: true });
      await confirmation.getByText(/Production team/).waitFor();
      await confirmation.getByRole('button', { name: 'Cancel', exact: true }).click();
      if (writes.length) throw new Error('Destination review unexpectedly submitted the draft');
    }
    await page.evaluate(({ storageKey, draft }) => {
      sessionStorage.setItem(storageKey, JSON.stringify(draft));
    }, { storageKey, draft });
    await page.setViewportSize({ width: 1440, height: 1000 });
    await page.goto(`${origin}/scheduled-messages/new`, { waitUntil: 'domcontentloaded' });
    const overflow = page.getByRole('alert').filter({ hasText: 'Message exceeds Telegram’s text limit' });
    await overflow.waitFor();
    const review = page.getByRole('button', { name: 'Review send', exact: true });
    if (!await review.isDisabled()) throw new Error('Over-limit roster can reach confirmation');
    if (await page.getByRole('alertdialog').count()) throw new Error('Invalid draft opened a confirmation');
    await overflow.scrollIntoViewIfNeeded();
    await page.screenshot({ path: 'output/playwright/scheduled-roster-overflow-desktop.png' });
    await page.setViewportSize({ width: 390, height: 844 });
    await overflow.scrollIntoViewIfNeeded();
    await page.screenshot({ path: 'output/playwright/scheduled-roster-overflow-portrait.png' });
    if (await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)) throw new Error('Scheduled composer overflows portrait viewport');
    const messageBody = page.getByRole('textbox', { name: 'Message body', exact: true });
    if (await messageBody.getAttribute('aria-multiline') !== 'true' || await messageBody.getAttribute('contenteditable') !== 'true') throw new Error('Message body is not a named multiline editable textbox');
    await messageBody.focus();
    await messageBody.press('ControlOrMeta+A');
    await messageBody.press('Backspace');
    await messageBody.pressSequentially('Shortened service reminder');
    await overflow.waitFor({ state: 'hidden' });
    if (!await review.isEnabled()) throw new Error('Corrected draft remains blocked');
    await review.focus();
    await review.press('Enter');
    await page.getByRole('alertdialog', { name: 'Send this message now?', exact: true }).getByRole('button', { name: 'Send now', exact: true }).click();
    await page.getByRole('region', { name: 'Notifications', exact: true }).getByText('Could not confirm readback. Retry this message.', { exact: true }).waitFor();
    if (writes.length !== 1 || writes[0].idempotencyKey !== key) throw new Error('First attempt lost reviewed identity');
    await page.reload();
    await messageBody.waitFor();
    if (await messageBody.innerText() !== 'Shortened service reminder') throw new Error('Ambiguous create reload lost reviewed content');
    await page.getByRole('button', { name: 'Review send', exact: true }).click();
    await page.getByRole('alertdialog', { name: 'Send this message now?', exact: true }).getByRole('button', { name: 'Send now', exact: true }).click();
    await page.waitForURL(`${origin}/scheduled-messages`);
    if (writes.length !== 2 || writes[1].idempotencyKey !== writes[0].idempotencyKey) throw new Error('Retry generated a fresh create identity');
    if (await page.evaluate(storageKey => sessionStorage.getItem(storageKey), storageKey)) throw new Error('Confirmed create retained stale reviewed attempt');
    await page.screenshot({ path: 'output/playwright/scheduled-create-retry-success.png' });
    await page.setViewportSize({ width: 1440, height: 1000 });
    await page.goto(`${origin}/account/settings/message-templates/request.created`);
    const templateBody = page.getByRole('textbox', { name: 'Message template body', exact: true });
    await templateBody.waitFor();
    if (await templateBody.getAttribute('aria-multiline') !== 'true' || await templateBody.getAttribute('contenteditable') !== 'true') throw new Error('Template body is not a named multiline editable textbox');
    await templateBody.focus();
    await templateBody.press('ArrowRight');
    if (!await templateBody.evaluate(element => element === document.activeElement)) throw new Error('Template textbox cannot receive keyboard focus');
    const templateText = await templateBody.innerText();
    await page.getByRole('button', { name: 'Source', exact: true }).click();
    await page.getByRole('textbox', { name: 'Message template source', exact: true }).waitFor();
    await page.getByRole('button', { name: 'Editor', exact: true }).click();
    await templateBody.waitFor();
    if (await templateBody.innerText() !== templateText) throw new Error('Switching template views changed content or lost its accessible label');
    await page.screenshot({ path: 'output/playwright/shared-editor-accessible-label.png' });
    if (missing.size || errors.length) throw new Error(JSON.stringify({ missing: [...missing], errors }));
    return { result: 'PASS', checks: ['mobile Messages has one New message CTA and no horizontal overflow', 'mobile overflow menu exposes refresh and Telegram sync actions', 'desktop/portrait retired destination focus, field error, and keyboard replacement', 'desktop/portrait overflow validation', 'named multiline textbox and keyboard editing', 'keyboard review', 'ambiguous create reload retains content and identity', 'successful retry clears attempt', 'template textbox label/focus survives Source/Editor switches'], createAttempts: writes.length, sameIdentity: writes[0].idempotencyKey === writes[1].idempotencyKey, missingFixtures: [...missing], pageErrors: errors };
  } finally {
    await context.close();
  }
}
