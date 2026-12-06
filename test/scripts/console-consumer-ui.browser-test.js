// Run against an isolated loopback Console preview. All APIs are intercepted.
async (page) => {
  const origin = new URL(page.url()).origin;
  if (!/^http:\/\/127\.0\.0\.1:\d+$/.test(origin)) throw new Error('Use an isolated loopback preview.');
  const workspaceId = 'consumer-workspace';
  const user = { id: 'consumer-user', email: 'consumer@example.test', name: 'Casey', surname: 'Member', emailVerified: true, image: null, avatarUrl: null, telegramChatId: null, currentDuty: null, statusMessage: null };
  let role = { id: 'consumer-role', name: 'Member', can_create: true, can_read: true, can_update: true, can_delete: true, can_manage_roles: true };
  const memberType = { id: 'consumer-type', name: 'Member', is_default: true };
  let venue = { id: 'consumer-venue', name: 'Main auditorium', active: true };
  const quote = { id: 'consumer-quote', text: 'Make room for thoughtful work.', attribution: 'A member', imageUrl: null, active: true, createdAt: '2026-11-01T10:00:00Z', updatedAt: '2026-11-01T10:00:00Z' };
  const quoteImage = 'apps/console/public/icons/icon-512.png';
  const imagePath = 'consumer/quote-banner.png';
  const createdQuotes = new Map();
  const quoteSaves = [];
  let imageUploadCount = 0;
  let uploadedImage;
  const booking = { id: 'consumer-booking', trackingCode: 'CONSUMER', title: 'Archived camera kit', bookedBy: 'Media team', checkedOutDate: '2026-11-01T10:00:00Z', expectedReturnAt: '2026-11-02T10:00:00Z', returnedDate: '2026-11-02T09:00:00Z', duration: '1 day', status: 'archived', items: [], createdAt: '2026-11-01T10:00:00Z', updatedAt: '2026-11-02T09:00:00Z' };
  const missing = new Set();
  const errors = [];
  const evidence = [];
  let appearance = 'light';
  const writes = [];
  const empty = new Set(['requests.list', 'requests.listArchived', 'requests.listAssignedIds', 'requests.listAssignees', 'equipment.list', 'checklists.list', 'venues.listEvents', 'venueBookings.list', 'streams.list', 'streams.listZoomMeetings', 'overview.scheduledMessages', 'users.invitations', 'users.requestAssignees', 'broadcasts.list', 'telegram.listGroups', 'notification-settings.templates', 'notification-settings.telegramGroups']);
  function recordError(error) { errors.push(error.message); }
  page.on('pageerror', recordError);
  await page.unroute('**/api/**');
  await page.route('**/api/**', async route => {
    const path = new URL(route.request().url()).pathname;
    if (path === '/api/auth/get-session') return route.fulfill({ json: { session: { id: 'consumer-session', userId: user.id, expiresAt: '2099-01-01T00:00:00Z' }, user } });
    if (path === '/api/storage/uploads' && route.request().method() === 'POST') {
      const { purpose, size, contentType } = route.request().postDataJSON();
      if (purpose !== 'quote-image') throw new Error(`Unexpected upload purpose ${purpose}`);
      imageUploadCount += 1;
      uploadedImage = { bucket: 'media', path: imagePath, url: `/api/storage/media/${imagePath}`, size, contentType };
      return route.fulfill({ json: { ...uploadedImage, id: 'quote-upload', chunkSize: size, expectedChunks: 1 } });
    }
    if (path === '/api/storage/uploads/quote-upload/chunks/0' || path === '/api/storage/uploads/quote-upload/finalize') return route.fulfill({ json: {} });
    if (path === '/api/storage/uploads/quote-upload') return route.fulfill({ json: { id: 'quote-upload', status: 'complete', errorCode: null, result: uploadedImage } });
    if (path === `/api/storage/media/${imagePath}`) return route.fulfill({ contentType: 'image/png', path: quoteImage });
    if (!path.startsWith('/api/platform/')) { missing.add(path); return route.fulfill({ status: 404, json: { error: { code: 'fixture_missing', message: path } } }); }
    const { operation, input } = route.request().postDataJSON();
    const key = `${path.split('/').pop()}.${operation}`;
    let json;
    if (key === 'users.getProfile') json = user;
    else if (key === 'users.getPreferences') json = { defaultCalendarView: 'week', overviewItemKinds: ['request'] };
    else if (key === 'workspaces.directory') json = { workspaces: [{ id: workspaceId, name: 'Consumer checks', slug: 'consumer-checks', description: null }], memberships: [{ workspaceId, userId: user.id, role }] };
    else if (key === 'dailyQuotes.getDaily') json = { quote, date: '2026-11-18', timezone: 'Africa/Johannesburg', overridden: false };
    else if (key === 'dailyQuotes.list') json = [quote, ...createdQuotes.values()];
    else if (key === 'dailyQuotes.save') {
      quoteSaves.push(input);
      const id = input.creationId ?? `unkeyed-${quoteSaves.length}`;
      if (!createdQuotes.has(id)) createdQuotes.set(id, { ...quote, id, text: input.text, attribution: input.attribution, imageUrl: input.imagePath ? `/api/storage/media/${input.imagePath}` : null });
      if (quoteSaves.length === 1) return route.fulfill({ status: 503, json: { error: { code: 'unavailable', message: 'The quote save reply was lost.' } } });
      json = createdQuotes.get(id);
    }
    else if (key === 'requests.listCategories') json = [{ id: 'video', key: 'video', name: 'Video', description: null, active: true }];
    else if (key === 'notification-settings.get') json = { workspaceId, timezone: 'Africa/Johannesburg', dateFormat: 'day-month-year-time', autoArchiveCompletedRequestsDays: 7, autoArchiveReturnedBookingsDays: 7 };
    else if (key === 'notification-settings.destinationReviews') json = { items: [], nextCursor: null };
    else if (key === 'streams.getYouTubeConnection' || key === 'streams.getZoomConnection') json = null;
    else if (key === 'venues.list') json = [venue];
    else if (key === 'venues.update') { writes.push(key); venue = { ...venue, ...input.draft }; json = venue; }
    else if (key === 'users.availableRoles') json = [role];
    else if (key === 'users.all') json = [user];
    else if (key === 'users.withRoles') json = [{ ...user, workspaceIds: [workspaceId], role, memberTypeId: memberType.id }];
    else if (key === 'users.memberTypes') json = [memberType];
    else if (key === 'telegram.scheduled.snapshot') json = { workspaceTimezone: 'Africa/Johannesburg', occurrences: [], schedules: [], memberTypes: [memberType], members: [], groups: [] };
    else if (key === 'discussion.listComments' || key === 'discussion.listActivity') json = { items: [], nextCursor: null };
    else if (key === 'bookings.list') json = [booking];
    else if (key === 'bookings.getById') json = booking;
    else if (empty.has(key)) json = [];
    else { missing.add(key); return route.fulfill({ status: 500, json: { error: { code: 'fixture_missing', message: key } } }); }
    return route.fulfill({ json });
  });

  async function visit(path) {
    await page.goto(`${origin}${path}`);
    await page.evaluate(value => { document.documentElement.dataset.theme = value; }, appearance);
  }
  async function settle() {
    await page.evaluate(async () => {
      await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
      await Promise.all(document.getAnimations().map(animation => animation.finished.catch(() => undefined)));
    });
  }
  async function assertContained(label) {
    const overflow = await page.evaluate(() => ({ width: innerWidth, scroll: document.documentElement.scrollWidth }));
    if (overflow.scroll > overflow.width + 1) throw new Error(`${label}: horizontal overflow ${JSON.stringify(overflow)}`);
  }
  async function assertHitTarget(locator, label) {
    await locator.scrollIntoViewIfNeeded();
    const result = await locator.evaluate(element => {
      const box = element.getBoundingClientRect();
      const hit = document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2);
      return { hit: Boolean(hit && (element === hit || element.contains(hit))), x: box.x, right: box.right, width: box.width, height: box.height };
    });
    if (!result.hit || result.x < 0 || result.right > (await page.viewportSize()).width) throw new Error(`${label}: blocked target ${JSON.stringify(result)}`);
    return result;
  }
  async function assertReturnedFocus(opener, label, dialogName) {
    await page.getByRole('dialog', { name: dialogName, exact: true }).waitFor({ state: 'hidden' });
    await settle();
    if (!await opener.evaluate(element => element === document.activeElement)) throw new Error(`${label}: close did not return focus to opener`);
  }
  const touch = await page.context().newCDPSession(page);
  try {
    for (const theme of ['light', 'dark']) {
      appearance = theme;
      await page.emulateMedia({ colorScheme: theme });
      for (const width of [1440, 390, 320]) {
        await page.setViewportSize({ width, height: 1000 });
        const label = `${width}-${theme}`;
        await visit(`/venue-catalog`);
        const rename = page.getByRole('button', { name: `Rename ${venue.name}`, exact: true });
        await rename.click();
        const input = page.getByRole('textbox', { name: `Venue name for ${venue.name}`, exact: true });
        await input.fill(`Auditorium ${label}`);
        const save = page.getByRole('button', { name: 'Save venue name', exact: true });
        const toggle = page.getByRole('switch');
        const saveBounds = await assertHitTarget(save, `${label} Save`);
        const toggleBounds = await assertHitTarget(toggle, `${label} Available`);
        if (toggleBounds.right > saveBounds.x) throw new Error(`${label}: venue Save overlaps Available`);
        if (width < 768 && (saveBounds.height < 44 || saveBounds.width < 44)) throw new Error(`${label}: rename target is smaller than 44px`);
        await assertContained(`${label} venue catalog`);
        await page.screenshot({ path: `output/playwright/consumer-venue-rename-${label}.png` });
        if (width === 320) {
          const bounds = await save.boundingBox();
          await touch.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: bounds.x + bounds.width / 2, y: bounds.y + bounds.height / 2 }] });
          await touch.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
        } else await save.click();
        await input.waitFor({ state: 'hidden' });
        await page.getByRole('button', { name: `Rename Auditorium ${label}`, exact: true }).waitFor();
        const venueSearch = page.getByRole('textbox', { name: 'Search venues', exact: true });
        await venueSearch.fill('No venue with this name');
        await page.getByText('No venues match your search', { exact: true }).waitFor();
        await page.getByRole('button', { name: 'Clear search', exact: true }).click();
        if (await venueSearch.inputValue() !== '') throw new Error(`${label}: venue clear search kept the query`);
        await page.getByRole('button', { name: `Rename Auditorium ${label}`, exact: true }).waitFor();

        await visit(`/members`);
        await page.getByRole('heading', { name: 'Members', exact: true }).waitFor();
        await page.getByText('consumer@example.test', { exact: true }).waitFor();
        const roleControl = page.getByRole('combobox', { name: 'Role for Casey', exact: true });
        const memberTypeControl = page.getByRole('combobox', { name: 'Member type for Casey', exact: true });
        await roleControl.waitFor();
        await memberTypeControl.waitFor();
        const headerRow = page.locator('div[aria-hidden="true"]').filter({ has: page.getByText('Name', { exact: true }) }).filter({ has: page.getByText('Member type', { exact: true }) });
        const headersVisible = await headerRow.first().isVisible();
        const columnLabels = await roleControl.evaluate((control) => {
          let row = control;
          while (row && !row.textContent.includes('consumer@example.test')) row = row.parentElement;
          return [...row.querySelectorAll('span')].filter((span) => ['Role', 'Member type'].includes(span.textContent.trim())).map((span) => ({ text: span.textContent.trim(), visible: span.checkVisibility() }));
        });
        const visibleColumnLabels = columnLabels.filter((entry) => entry.visible).map((entry) => entry.text).sort().join('|');
        if (width >= 768 && !headersVisible) throw new Error(`${label}: member column headers are not visible`);
        if (width >= 768 && visibleColumnLabels) throw new Error(`${label}: member rows repeat the column labels beside the headers`);
        if (width < 768 && headersVisible) throw new Error(`${label}: member column headers should be hidden on phones`);
        if (width < 768 && visibleColumnLabels !== 'Member type|Role') throw new Error(`${label}: member rows do not label Role and Member type on phones (${visibleColumnLabels || 'none'})`);
        await assertContained(`${label} members`);
        await page.screenshot({ path: `output/playwright/consumer-members-${label}.png` });

        await visit(`/account/settings?tab=notifications`);
        const template = page.getByRole('link', { name: 'Request created', exact: true });
        await template.waitFor();
        await template.scrollIntoViewIfNeeded();
        const trailing = await template.locator('svg').last().boundingBox();
        const templateBounds = await template.boundingBox();
        if (!trailing || !templateBounds || trailing.x < templateBounds.x + templateBounds.width / 2) throw new Error(`${label}: template chevron wrapped to the left`);
        await template.waitFor();
        const chevron = template.locator('svg').last();
        const alignment = await template.evaluate((element) => {
          const title = element.querySelector('h3, h4, [class*="font-semibold"]') ?? element.querySelector('span');
          const icon = element.querySelector('svg');
          const root = element.getBoundingClientRect();
          const bounds = icon.getBoundingClientRect();
          return { root: { x: root.x, y: root.y, width: root.width, height: root.height }, icon: { x: bounds.x, y: bounds.y, right: bounds.right, bottom: bounds.bottom }, title: title?.textContent };
        });
        await chevron.waitFor();
        if (alignment.icon.x < alignment.root.x + alignment.root.width / 2 || alignment.icon.bottom > alignment.root.y + alignment.root.height) throw new Error(`${label}: template chevron wrapped left ${JSON.stringify(alignment)}`);
        await assertContained(`${label} notification templates`);
        await page.screenshot({ path: `output/playwright/consumer-templates-${label}.png` });

        await visit(`/daily-quotes`);
        const quoteToggle = await assertHitTarget(page.getByRole('switch'), `${label} quote status`);
        const quoteUseToday = await assertHitTarget(page.getByRole('button', { name: `Use today: ${quote.text}`, exact: true }), `${label} Use today`);
        const quoteEdit = await assertHitTarget(page.getByRole('button', { name: `Edit quote: ${quote.text}`, exact: true }), `${label} quote Edit`);
        if (quoteToggle.right > quoteUseToday.x || quoteUseToday.right > quoteEdit.x) throw new Error(`${label}: quote controls overlap`);
        if (width < 768 && (quoteUseToday.width < 44 || quoteUseToday.height < 44 || quoteEdit.width < 44 || quoteEdit.height < 44)) throw new Error(`${label}: quote action target is smaller than 44px`);
        const add = page.getByRole('button', { name: 'Add quote', exact: true });
        await add.focus();
        await add.press('Enter');
        await page.getByRole('textbox', { name: 'Quote', exact: true }).waitFor();
        await settle();
        await assertContained(`${label} quote editor`);
        await page.screenshot({ path: `output/playwright/consumer-quote-dialog-${label}.png` });
        await page.keyboard.press('Escape');
        await assertReturnedFocus(add, `${label} Add quote`, 'Add quote');
        const edit = page.getByRole('button', { name: `Edit quote: ${quote.text}`, exact: true });
        await edit.focus();
        await edit.press('Enter');
        const quoteText = page.getByRole('textbox', { name: 'Quote', exact: true });
        await quoteText.waitFor();
        if (await quoteText.inputValue() !== quote.text) throw new Error(`${label}: registered Edit trigger reset quote draft`);
        await page.getByRole('button', { name: 'Cancel', exact: true }).click();
        await assertReturnedFocus(edit, `${label} Edit quote`, 'Edit quote');
        if (width === 1440 && theme === 'light') {
          const addQuote = page.getByRole('button', { name: 'Add quote', exact: true });
          await addQuote.click();
          const draftDialog = page.getByRole('dialog', { name: 'Add quote', exact: true });
          const unsavedText = 'Keep this quote draft until I discard it.';
          const draftInput = draftDialog.getByRole('textbox', { name: 'Quote', exact: true });
          await draftInput.fill(unsavedText);
          await page.keyboard.press('Escape');
          const discardDialog = page.getByRole('dialog', { name: 'Unsaved changes', exact: true });
          await discardDialog.getByText('Discard the unsaved quote changes and close the editor?', { exact: true }).waitFor();
          const savesBeforeDiscard = quoteSaves.length;
          await discardDialog.getByRole('button', { name: 'Cancel', exact: true }).click();
          await discardDialog.waitFor({ state: 'hidden' });
          await draftDialog.waitFor();
          if (await draftInput.inputValue() !== unsavedText) throw new Error(`${label}: Cancel discarded the unsaved quote draft`);
          await page.keyboard.press('Escape');
          await page.getByRole('dialog', { name: 'Unsaved changes', exact: true }).getByRole('button', { name: 'Discard', exact: true }).click();
          await draftDialog.waitFor({ state: 'hidden' });
          if (quoteSaves.length !== savesBeforeDiscard) throw new Error(`${label}: discarding a quote draft made a save request`);
        }
        await assertContained(`${label} daily quotes`);
        await page.screenshot({ path: `output/playwright/consumer-quotes-${label}.png` });
        evidence.push({ viewport: label, venue: 'mouse/touch rename saved; toggle and save independently hit-testable', members: 'Role and Member type headers on wider screens; inline field labels on phones', templates: 'chevron remains trailing', quotes: 'Add and Edit keyboard opening, Escape/Cancel restore opener; Edit retains quote' });
      }
    }
    await visit('/daily-quotes');
    await page.getByRole('button', { name: 'Add quote', exact: true }).click();
    const dialog = page.getByRole('dialog', { name: 'Add quote', exact: true });
    const newQuote = 'A quote saved once when its reply is lost.';
    const quoteText = dialog.getByRole('textbox', { name: 'Quote', exact: true });
    const saveQuote = dialog.getByRole('button', { name: 'Save quote', exact: true });
    await quoteText.fill(newQuote);
    await dialog.locator('input[type="file"]').setInputFiles(quoteImage);
    await dialog.getByRole('img', { name: 'Banner image preview' }).waitFor();
    await saveQuote.click();
    const notifications = page.getByRole('region', { name: 'Notifications', exact: true });
    await notifications.getByText("Couldn't save quote", { exact: true }).waitFor();
    await notifications.getByText('The quote save reply was lost.', { exact: true }).waitFor();
    if (await dialog.getByRole('alert').count()) throw new Error('Daily Quote save failure remained inline after moving to notifications');
    if (await quoteText.inputValue() !== newQuote) throw new Error('Daily Quote retry lost the draft');
    await saveQuote.click();
    await dialog.waitFor({ state: 'hidden' });
    const [firstSave, retrySave] = quoteSaves;
    if (quoteSaves.length !== 2 || !/^[0-9a-f-]{36}$/.test(firstSave.creationId) || firstSave.creationId !== retrySave.creationId || createdQuotes.size !== 1) throw new Error('Daily Quote retry used a different creation identity');
    if (imageUploadCount !== 1 || firstSave.imagePath !== imagePath || retrySave.imagePath !== imagePath) throw new Error('Daily Quote retry did not reuse the finalized image');
    await visit('/daily-quotes');
    await page.getByText(newQuote, { exact: true }).waitFor();
    if (await page.getByText(newQuote, { exact: true }).count() !== 1) throw new Error('Daily Quote retry produced duplicate records');

    await visit(`/scheduled-messages/new`);
    const settings = page.getByRole('link', { name: 'Telegram settings', exact: true });
    await settings.waitFor();
    if (await settings.getAttribute('href') !== '/telegram') throw new Error('No-group recovery link does not target Telegram');
    await assertHitTarget(settings, 'Administrator Telegram destination recovery');
    await settings.focus();
    await page.screenshot({ path: 'output/playwright/scheduled-admin-recovery.png' });
    await settings.press('Enter');
    await page.getByRole('heading', { name: 'Telegram', exact: true }).waitFor();
    const adminRole = role;
    role = { ...role, name: 'Editor', can_manage_roles: false };
    await visit('/scheduled-messages/new');
    const editorRecovery = page.getByText('Ask a workspace administrator to link a Telegram group.', { exact: true });
    await editorRecovery.waitFor();
    await assertHitTarget(editorRecovery, 'Editor Telegram destination recovery');
    if (await settings.count()) throw new Error('Editor was offered a Telegram settings link without permission');
    if (new URL(page.url()).pathname !== '/scheduled-messages/new') throw new Error('Editor cannot stay on the composer');
    await assertContained('Editor Telegram destination recovery');
    await page.screenshot({ path: 'output/playwright/scheduled-editor-recovery.png' });
    role = adminRole;
    await visit(`/bookings/${booking.id}`);
    const status = page.getByRole('combobox', { name: 'Booking status', exact: true });
    await status.waitFor();
    if ((await status.innerText()).trim() !== 'Archived') throw new Error(`Archived booking status is not readable: ${await status.innerText()}`);
  } finally {
    await touch.detach();
    page.off('pageerror', recordError);
  }
  if (errors.length) throw new Error(`Browser exceptions: ${errors.join('; ')}`);
  if (missing.size) throw new Error(`Missing fixtures: ${[...missing].join(', ')}`);
  if (writes.length !== 6) throw new Error(`Expected six venue rename saves, received ${writes.length}`);
  return { passed: ['consumer collection/dialog layouts at 1440/390/320 light/dark', 'venue rename mouse/touch targets and empty-search recovery', 'Daily Quote modal focus return, retained edit data and unsaved draft cancel/discard', 'Daily Quote lost reply retains one creation identity and finalized image', 'Scheduled recovery links to Telegram for administrators and shows contact instructions for editors', 'archived booking readable status'], evidence };
}
