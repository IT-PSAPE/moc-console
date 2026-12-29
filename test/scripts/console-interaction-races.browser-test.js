// Run against the isolated production Console preview with Playwright CLI.
// API requests are fixtures; no live writes occur.
async (page) => {
  const origin = new URL(page.url()).origin;
  if (!/^http:\/\/127\.0\.0\.1:\d+$/.test(origin)) throw new Error('Use an isolated loopback preview.');
  const user = { id: 'race-user', email: 'races@example.test', name: 'Interaction', surname: 'Reviewer', emailVerified: true, image: null };
  const role = { id: 'race-admin', name: 'Admin', can_create: true, can_read: true, can_update: true, can_delete: true, can_manage_roles: true };
  const now = new Date().toISOString();
  const allocatedCamera = { id: 'race-booking-item', equipmentId: 'race-reserved-camera', equipmentName: 'Reserved camera', serialNumber: 'RACE-002', equipmentCategory: 'camera', equipmentThumbnail: null };
  const records = {
    equipment: { id: 'race-camera', name: 'Race camera', serialNumber: 'RACE-001', category: 'camera', status: 'available', location: 'Original location', lastActiveDate: now, bookedBy: null, thumbnail: null, updatedAt: now },
    requests: { id: 'race-request', title: 'Race request', status: 'not_started', category: 'video', categoryName: 'Video', createdAt: now, updatedAt: now, dueDate: now, requestedBy: 'Review team', who: '', what: '', when: '', where: '', why: '', how: '', flow: '' },
    bookings: { id: 'race-booking', trackingCode: 'RACE123', title: 'Race booking', bookedBy: 'Review team', status: 'booked', checkedOutDate: '2001-02-02T10:00:00.000000Z', expectedReturnAt: '2001-02-03T10:00:00.000000Z', returnedDate: null, actualCheckedOutAt: null, duration: '1 day', requestedEquipment: [allocatedCamera.equipmentName], items: [allocatedCamera], createdAt: now, updatedAt: now },
  };
  let checklist = { id: 'race-checklist', kind: 'instance', name: 'Race checklist', description: '', items: [], sections: [{ id: 'race-section', name: 'Production', items: [{ id: 'race-item', label: 'Check camera', checked: false }] }], createdAt: now, updatedAt: now };
  const missing = new Set();
  const pageErrors = [];
  let serverVersion = Date.UTC(2099, 0, 1);
  function nextVersion() { serverVersion += 1000; return new Date(serverVersion).toISOString(); }
  let currentScenario;
  let holdChecklist;
  const empty = new Set(['requests.listArchived', 'requests.listAssignedIds', 'requests.listAssignees', 'venues.list', 'venues.listEvents', 'venueBookings.list', 'streams.list', 'streams.listZoomMeetings', 'streams.listProviderCreateAttempts', 'overview.scheduledMessages', 'users.all', 'users.requestAssignees', 'users.withRoles', 'users.invitations', 'users.memberTypes', 'broadcasts.list', 'telegram.listGroups', 'notification-settings.templates', 'notification-settings.telegramGroups']);
  function recordError(error) { pageErrors.push(error.message); }
  page.on('pageerror', recordError);
  await page.unroute('**/api/**');
  await page.route('**/api/**', async route => {
    const path = new URL(route.request().url()).pathname;
    if (path === '/api/auth/get-session') return route.fulfill({ json: { session: { id: 'race-session', userId: user.id, expiresAt: '2099-01-01T00:00:00Z' }, user } });
    if (path === '/api/notifications/internal/entity-changed') return route.fulfill({ json: { attempted: 0, dispatched: 0, failed: 0, pendingRetry: 0 } });
    if (!path.startsWith('/api/platform/')) { missing.add(path); return route.fulfill({ status: 404, json: { error: { code: 'fixture_missing', message: path } } }); }
    const { operation, input } = route.request().postDataJSON();
    const capability = path.split('/').pop();
    const key = `${capability}.${operation}`;
    if (key === 'equipment.updateStatus' || key === 'bookings.updateStatus' || key === 'requests.setStatus') {
      const scenario = currentScenario;
      scenario.writes.push(input.status);
      if (scenario.writes.length === 1) { scenario.started(); await scenario.gate; }
      const attempt = scenario.writes.length;
      if (attempt === 1 && scenario.conflict) {
        records.bookings = { ...records.bookings, status: 'returned', actualCheckedOutAt: now, returnedDate: now, updatedAt: nextVersion() };
      }
      if (capability !== 'equipment' && input.expectedUpdatedAt !== records[capability].updatedAt) {
        if (!scenario.conflict) throw new Error(`${capability} did not send the exact current version`);
        return route.fulfill({ status: 409, json: { error: { code: 'stale_booking', message: 'This booking changed elsewhere.' } } });
      }
      if ((attempt === 1 && scenario.failFirst) || (attempt === 2 && scenario.failSecond)) {
        if (scenario.failSecond) records[capability] = { ...records[capability], location: 'Server refreshed location', updatedAt: nextVersion() };
        return route.fulfill({ status: 503, json: { error: { code: 'unavailable', message: 'Delayed status write failed.' } } });
      }
      records[capability] = { ...records[capability], status: input.status, updatedAt: nextVersion() };
      if (capability === 'bookings' && input.status === 'checked_out') records.bookings.actualCheckedOutAt = now;
      if (capability === 'bookings' && input.status === 'returned') records.bookings.returnedDate = now;
      return route.fulfill({ json: records[capability] });
    }
    let json;
    if (Object.hasOwn(records, capability) && operation === 'list') json = [records[capability]];
    else if (Object.hasOwn(records, capability) && operation === 'getById') json = records[capability];
    else if (key === 'bookings.update') {
      const { booking } = input;
      if (booking.checkedOutDate !== records.bookings.checkedOutDate || booking.expectedReturnAt !== records.bookings.expectedReturnAt || booking.updatedAt !== records.bookings.updatedAt || booking.status !== 'checked_out') throw new Error('Booking detail changed the plan or used the wrong version during checkout');
      records.bookings = { ...booking, actualCheckedOutAt: now, updatedAt: nextVersion() };
      json = records.bookings;
    }
    else if (key === 'checklists.list') json = [checklist];
    else if (key === 'checklists.getById') json = checklist;
    else if (key === 'checklists.save') {
      const held = holdChecklist;
      holdChecklist = undefined;
      if (held) { held.started(); await held.gate; }
      checklist = { ...input.checklist, name: held ? 'Server checklist title' : input.checklist.name, sections: held ? input.checklist.sections.map(section => ({ ...section, name: 'Refreshed production' })) : input.checklist.sections, updatedAt: nextVersion() };
      json = checklist;
    }
    else if (key === 'discussion.listComments' || key === 'discussion.listActivity') json = { items: [], nextCursor: null };
    else if (key === 'users.getProfile') json = { ...user, avatarUrl: null, telegramChatId: null, currentDuty: null, statusMessage: null };
    else if (key === 'users.getPreferences') json = { defaultCalendarView: 'week', overviewItemKinds: ['request'] };
    else if (key === 'workspaces.directory') json = { workspaces: [{ id: 'race-workspace', name: 'Race checks', slug: 'race-checks', description: null }], memberships: [{ workspaceId: 'race-workspace', userId: user.id, role }] };
    else if (key === 'dailyQuotes.getDaily') json = { quote: null, date: '2026-11-18', timezone: 'Africa/Johannesburg', overridden: false };
    else if (key === 'requests.listCategories') json = [{ id: 'video', key: 'video', name: 'Video', description: null, active: true }];
    else if (key === 'users.availableRoles') json = [role];
    else if (key === 'users.checklistAssignees') json = { members: [], items: {} };

    else if (key === 'notification-settings.get') json = { workspaceId: 'race-workspace', timezone: 'Africa/Johannesburg', dateFormat: 'day-month-year-time', autoArchiveCompletedRequestsDays: 7, autoArchiveReturnedBookingsDays: 7 };
    else if (key === 'streams.getYouTubeConnection' || key === 'streams.getZoomConnection') json = null;
    else if (empty.has(key)) json = [];
    else { missing.add(key); return route.fulfill({ status: 500, json: { error: { code: 'fixture_missing', message: key } } }); }
    return route.fulfill({ json });
  });

  function column(label) { return page.getByText(label, { exact: true }).locator('..').locator('..'); }
  function gate() {
    let release;
    let started;
    const promise = new Promise(resolve => { release = resolve; });
    const began = new Promise(resolve => { started = resolve; });
    return { gate: promise, release, started, began };
  }
  async function moveCard(name, label) {
    const source = page.getByRole('button', { name: new RegExp(`^${name}`) }).first();
    const target = column(label).locator(':scope > div').last();
    await source.scrollIntoViewIfNeeded();
    // The previous drop overlay must release the pointer before the next real drag.
    await source.click({ trial: true });
    const from = await source.boundingBox();
    const to = await target.boundingBox();
    if (!from || !to) throw new Error('Kanban drag has no pointer target');
    await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
    await page.mouse.down();
    await page.mouse.move(from.x + from.width / 2 + 12, from.y + from.height / 2 + 12, { steps: 3 });
    await page.mouse.move(to.x + to.width / 2, to.y + to.height / 2, { steps: 12 });
    await page.mouse.up();
    await column(label).getByRole('button', { name: new RegExp(`^${name}`) }).waitFor();
    await page.waitForFunction(name => Array.from(document.querySelectorAll('button')).filter(button => button.textContent.startsWith(name)).length === 1, name);
  }
  async function enableStatus(capability, label) {
    await page.getByRole('button', { name: `${capability[0].toUpperCase()}${capability.slice(1, capability === 'equipment' ? undefined : -1)} options`, exact: true }).click();
    const status = page.getByRole('checkbox', { name: label, exact: true });
    // Some statuses are on by default. The checkbox is controlled by the URL filter, which commits after
    // the click, so wait for the checked state instead of check(), which reads it once.
    if (await status.getAttribute('aria-checked') !== 'true') {
      await status.click();
      await status.and(page.locator('[aria-checked=true]')).waitFor();
    }
    await page.keyboard.press('Escape');
    await status.waitFor({ state: 'hidden' });
  }
  async function exerciseMoves(scenario) {
    currentScenario = { ...scenario, ...gate(), writes: [] };
    const test = currentScenario;
    await page.goto(`${origin}/${scenario.capability}?view=kanban&workView=all`);
    await enableStatus(scenario.capability, scenario.secondLabel);
    await page.getByRole('button', { name: new RegExp(`^${scenario.name}`) }).waitFor();
    await moveCard(scenario.name, scenario.firstLabel);
    await test.began;
    await moveCard(scenario.name, scenario.secondLabel);
    if (test.writes.length !== 1) throw new Error(`${scenario.capability} sent overlapping status writes`);
    const finalResponse = page.waitForResponse(response => response.url().endsWith(`/api/platform/${scenario.capability}`) && (scenario.conflict ? response.request().postDataJSON().operation === 'getById' : response.request().postDataJSON().input?.status === scenario.secondStatus));
    test.release();
    await finalResponse;
    await page.getByText(scenario.failSecond || scenario.conflict ? "Couldn't update status" : `Moved to ${scenario.secondLabel}`, { exact: true }).first().waitFor();
    const finalLabel = scenario.failSecond ? scenario.firstLabel : scenario.secondLabel;
    await column(finalLabel).getByRole('button', { name: new RegExp(`^${scenario.name}`) }).waitFor();
    const expectedWrites = scenario.conflict ? [scenario.firstStatus] : [scenario.firstStatus, scenario.secondStatus];
    if (test.writes.join(',') !== expectedWrites.join(',')) throw new Error('Rapid drag order or conflict handling changed');
    if (scenario.failFirst && await page.getByText("Couldn't update status", { exact: true }).count()) throw new Error('An obsolete failure produced feedback');
    await page.screenshot({ path: `output/playwright/${scenario.capability}-${scenario.conflict ? 'conflicted' : 'ordered'}-drags.png` });
    if (scenario.failSecond) {
      const opener = column(finalLabel).getByRole('button', { name: new RegExp(`^${scenario.name}`) });
      await opener.focus();
      await opener.press('Enter');
      if (await page.getByRole('textbox', { name: 'Equipment location', exact: true }).inputValue() !== 'Server refreshed location') throw new Error('Failure recovery lost server metadata');
      await page.getByRole('button', { name: 'Close equipment', exact: true }).click();
    }
    await page.reload();
    await enableStatus(scenario.capability, scenario.secondLabel);
    await column(finalLabel).getByRole('button', { name: new RegExp(`^${scenario.name}`) }).waitFor();
  }
  async function exerciseBookingDetail() {
    records.bookings = { ...records.bookings, status: 'booked', returnedDate: null, actualCheckedOutAt: null, updatedAt: nextVersion() };
    await page.goto(`${origin}/bookings/${records.bookings.id}`);
    const status = page.getByRole('combobox', { name: 'Booking status', exact: true });
    await status.click();
    await page.getByRole('option', { name: 'Checked out', exact: true }).click();
    await page.getByRole('button', { name: 'Save', exact: true }).click();
    await page.getByText('Booking saved', { exact: true }).waitFor();
    for (const viewport of [{ width: 1440, height: 900 }, { width: 390, height: 844 }]) {
      await page.setViewportSize(viewport);
      await page.getByText('Planned checkout', { exact: true }).waitFor();
      await page.getByText('Expected return', { exact: true }).waitFor();
      await page.getByText('Checked out', { exact: true }).first().waitFor();
      await page.screenshot({ path: `output/playwright/booking-checkout-fields-${viewport.width}.png` });
    }
    await page.setViewportSize({ width: 2048, height: 1100 });
  }
  async function exerciseUnmount(failFirst) {
    records.equipment = { ...records.equipment, status: 'available' };
    currentScenario = { ...gate(), writes: [], failFirst };
    const scenario = currentScenario;
    await page.goto(`${origin}/equipment?view=kanban`);
    await page.getByRole('button', { name: /^Race camera/ }).waitFor();
    await moveCard('Race camera', 'Booked');
    await scenario.began;
    await page.getByRole('button', { name: 'Equipment options', exact: true }).click();
    const listButton = page.getByRole('button', { name: 'List', exact: true });
    await listButton.focus();
    await listButton.press('Enter');
    await page.waitForURL(url => url.searchParams.get('view') !== 'kanban');
    await page.waitForFunction(() => Array.from(document.querySelectorAll('button')).some(element => element.textContent.trim() === 'List' && element.getAttribute('aria-pressed') === 'true'));
    await page.keyboard.press('Escape');
    const completed = page.waitForResponse(response => response.url().endsWith('/api/platform/equipment') && response.request().postDataJSON().operation === (failFirst ? 'getById' : 'updateStatus'));
    scenario.release();
    await completed;
    const finalLabel = failFirst ? 'Available' : 'Booked';
    await column(finalLabel).getByRole('button', { name: /^Race camera/ }).waitFor();
    if (await page.getByText("Couldn't update status", { exact: true }).count() || await page.getByText('Moved to Booked', { exact: true }).count()) throw new Error('Unmounted board emitted status feedback');
    await page.screenshot({ path: `output/playwright/kanban-unmount-${failFirst ? 'failure' : 'success'}-settled.png` });
    await page.reload();
    await column(finalLabel).getByRole('button', { name: /^Race camera/ }).waitFor();
  }
  try {
    await page.setViewportSize({ width: 2048, height: 1100 });
    await exerciseMoves({ capability: 'equipment', name: 'Race camera', firstLabel: 'Booked', firstStatus: 'booked', secondLabel: 'Maintenance', secondStatus: 'maintenance', failFirst: true });
    await exerciseMoves({ capability: 'requests', name: 'Race request', firstLabel: 'In progress', firstStatus: 'in_progress', secondLabel: 'Completed', secondStatus: 'completed' });
    const bookings = { capability: 'bookings', name: 'Race booking', firstLabel: 'Checked out', firstStatus: 'checked_out', secondLabel: 'Returned', secondStatus: 'returned' };
    await exerciseMoves(bookings);
    records.bookings = { ...records.bookings, status: 'booked', returnedDate: null, actualCheckedOutAt: null, updatedAt: nextVersion() };
    await exerciseMoves({ ...bookings, conflict: true });
    await exerciseBookingDetail();
    records.equipment = { ...records.equipment, status: 'available' };
    await exerciseMoves({ capability: 'equipment', name: 'Race camera', firstLabel: 'Booked', firstStatus: 'booked', secondLabel: 'Maintenance', secondStatus: 'maintenance', failSecond: true });

    await exerciseUnmount(true);
    await exerciseUnmount(false);

    await page.goto(`${origin}/checklists/race-checklist`);
    await page.getByRole('button', { name: 'Edit Checklist name', exact: true }).waitFor();
    const held = gate();
    holdChecklist = held;
    await page.getByRole('checkbox', { name: 'Mark Check camera complete', exact: true }).click();
    await held.began;
    await page.getByRole('button', { name: 'Edit Checklist name', exact: true }).click();
    const title = page.getByRole('textbox', { name: 'Checklist name', exact: true });
    await title.fill('Local checklist title');
    const saved = page.waitForResponse(response => response.url().endsWith('/api/platform/checklists') && response.request().postDataJSON().operation === 'save');
    held.release();
    await saved;
    await page.getByRole('button', { name: 'Toggle section Refreshed production', exact: true }).waitFor();
    if (await title.inputValue() !== 'Local checklist title') throw new Error('Concurrent checklist save discarded the dirty title');
    await page.screenshot({ path: 'output/playwright/inline-title-kept-during-refresh.png' });
    const titleSaved = page.waitForResponse(response => response.url().endsWith('/api/platform/checklists') && response.request().postDataJSON().operation === 'save' && response.request().postDataJSON().input.checklist.name === 'Local checklist title');
    await title.press('Enter');
    await titleSaved;
    await page.getByRole('button', { name: 'Edit Checklist name', exact: true }).filter({ hasText: 'Local checklist title' }).waitFor();
    await page.reload();
    await page.getByRole('button', { name: 'Edit Checklist name', exact: true }).filter({ hasText: 'Local checklist title' }).waitFor();
  } finally {
    currentScenario?.release();
    holdChecklist?.release();
    page.off('pageerror', recordError);
  }
  if (pageErrors.length) throw new Error(`Browser exceptions: ${pageErrors.join('; ')}`);
  if (missing.size) throw new Error(`Missing fixtures: ${[...missing].join(', ')}`);
  return { passed: ['Equipment, Requests, and Bookings rapid real pointer drags', 'ordered success, exact versions and conflict recovery', 'overdue booking checkout and distinct planned and actual dates on desktop and phone', 'same-scope success/failure cache settlement after board unmount without stale feedback', 'dirty checklist title survives concurrent save'], missing: [...missing] };
}
