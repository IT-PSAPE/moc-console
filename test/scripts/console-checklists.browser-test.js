// Real Console entry points, isolated loopback preview and fixture-only API calls.
async (page) => {
  const origin = new URL(page.url()).origin;
  if (!/^http:\/\/127\.0\.0\.1:\d+$/.test(origin)) throw new Error('Use an isolated loopback preview.');
  page.removeAllListeners('dialog');
  page.on('dialog', dialog => dialog.accept());
  const user = { id: 'checklist-user', email: 'checklist@example.test', name: 'Craig', surname: 'Reviewer', emailVerified: true, image: null };
  const role = { id: 'checklist-admin', name: 'Admin', can_create: true, can_read: true, can_update: true, can_delete: true, can_manage_roles: true };
  const now = new Date().toISOString();
  let version = 0;
  function nextVersion() { return new Date(Date.UTC(2099, 0, 1, 0, 0, ++version)).toISOString(); }
  const run = { id: 'checklist-run', kind: 'instance', name: 'Production readiness', description: 'Optional preparation notes', items: [{ id: 'batteries', label: 'Charge batteries', checked: false }, { id: 'audio', label: 'Check audio', checked: false }], sections: [{ id: 'section', name: 'Before service', items: [{ id: 'section-item', label: 'Prepare stage', checked: false }] }], createdAt: now, updatedAt: now };
  const template = { ...structuredClone(run), id: 'checklist-template', kind: 'template', name: 'Service template' };
  const checklists = [run, template];
  const request = { id: 'checklist-request', title: 'Sunday production', status: 'not_started', category: 'event', categoryName: 'Event', createdAt: now, updatedAt: now, dueDate: null, requestedBy: 'Production team', who: '', what: '', when: '', where: '', why: '', how: '', flow: '' };
  const teammate = { ...user, id: 'helper', name: 'Ada', surname: 'Helper', email: 'ada@example.test' };
  const people = [teammate, user];
  const roster = new Set();
  const editSessions = [];
  const assignments = new Map();
  const assigneeWrites = [];
  const writes = [];
  const missing = new Set();
  const errors = [];
  let listFailures = 0;
  let readFailures = 0;
  let nextWrite = null;
  let assignmentListFailure = false;
  let checklistAssigneeReadFailure = false;
  let checklistAssigneeWriteFailure = false;
  let heldAssignment = null;
  let pendingChecklistList = null;
  const empty = new Set(['equipment.list','bookings.list','requests.list','requests.listArchived','requests.listAssignedIds', 'requests.listAssignees','requests.listCategories','venues.list','venues.listEvents','venueBookings.list','streams.list','streams.listZoomMeetings', 'streams.listProviderCreateAttempts','overview.scheduledMessages','users.all','users.requestAssignees','users.withRoles','users.invitations','users.memberTypes','broadcasts.list','telegram.listGroups','notification-settings.templates','notification-settings.telegramGroups']);
  page.removeAllListeners('pageerror');
  page.on('pageerror', error => errors.push(error.message));
  await page.unroute('**/api/**');
  await page.route('**/api/**', async route => {
    const path = new URL(route.request().url()).pathname;
    if (path === '/api/auth/get-session') return route.fulfill({ json: { session: { id: 'checklist-session', userId: user.id, expiresAt: '2099-01-01T00:00:00Z' }, user } });
    if (path === '/api/notifications/assignment') return route.fulfill({ json: null });
    if (!path.startsWith('/api/platform/')) { missing.add(path); return route.fulfill({ status: 404, json: { error: { code: 'fixture_missing', message: path } } }); }
    const { operation, input } = route.request().postDataJSON();
    const key = `${path.split('/').pop()}.${operation}`;
    if (input?.checklist?.id === 'reuse' || input?.itemId === 'cords' || (input?.checklistId === 'reuse' && key.startsWith('checklists.'))) editSessions.push(input.activitySessionId);
    let json;
    if (key === 'users.getProfile') json = { ...user, avatarUrl: null, telegramChatId: null, currentDuty: null, statusMessage: null };
    else if (key === 'users.getPreferences') json = { defaultCalendarView: 'week', overviewItemKinds: ['request','equipment','venue','stream','message'] };
    else if (key === 'workspaces.directory') json = { workspaces: [{ id: 'checklist-workspace', name: 'Media team', slug: 'media-team', description: null }, { id: 'checklist-other', name: 'Other team', slug: 'other-team', description: null }], memberships: [{ workspaceId: 'checklist-workspace', userId: user.id, role }, { workspaceId: 'checklist-other', userId: user.id, role }] };
    else if (key === 'dailyQuotes.getDaily') json = { quote: null, date: '2026-11-18', timezone: 'Africa/Johannesburg', overridden: false };
    else if (key === 'checklists.list') {
      if (pendingChecklistList) await pendingChecklistList.promise;
      if (listFailures-- > 0) return route.fulfill({ status: 503, json: { error: { code: 'unavailable', message: 'Collection unavailable. Try again.' } } });
      json = route.request().headers()['x-moc-workspace'] === 'checklist-other' ? [] : checklists;
    }
    else if (key === 'checklists.getById') {
      if (readFailures-- > 0) return route.fulfill({ status: 503, json: { error: { code: 'unavailable', message: 'Created run readback unavailable.' } } });
      json = checklists.find(item => item.id === input.id) ?? null;
    }
    else if (key === 'requests.list') json = [request];
    else if (key === 'requests.getById') json = input.id === request.id ? request : null;
    else if (key === 'requests.listCategories') json = [{ id: 'event', key: 'event', name: 'Event', active: true }];
    else if (key === 'checklists.listAssignedItemIds') {
      if (assignmentListFailure) return route.fulfill({ status: 503, json: { error: { code: 'unavailable', message: 'Assignment list unavailable.' } } });
      json = [...assignments].filter(([, id]) => id === user.id).map(([itemId]) => itemId);
    }
    else if (key === 'checklists.addAssignee' || key === 'checklists.removeAssignee') {
      assigneeWrites.push({ key, itemId: input.itemId, userId: input.userId });
      if (heldAssignment) await heldAssignment.promise;
      if (checklistAssigneeWriteFailure) return route.fulfill({ status: 503, json: { error: { code: 'unavailable', message: 'Assignment update unavailable.' } } });
      if (key === 'checklists.addAssignee') { assignments.set(input.itemId, input.userId); if (input.itemId === 'cords') roster.add(input.userId); json = true; }
      else { assignments.delete(input.itemId); json = null; }
    }
    else if (key === 'checklists.addMember' || key === 'checklists.removeMember') {
      if (key === 'checklists.addMember') roster.add(input.userId);
      else roster.delete(input.userId);
      json = null;
    }
    else if (key === 'checklists.clearAssignments' || key === 'checklists.resetRun') {
      const target = checklists.find(item => item.id === input.checklistId);
      const ids = [...target.items, ...target.sections.flatMap(section => section.items)].map(item => item.id);
      json = ids.map(id => assignments.get(id)).filter(Boolean);
      ids.forEach(id => assignments.delete(id));
      if (key === 'checklists.resetRun') {
        if (input.expectedUpdatedAt !== target.updatedAt) throw new Error('Reset did not use the observed checklist version');
        for (const item of [...target.items, ...target.sections.flatMap(section => section.items)]) item.checked = false;
        target.updatedAt = nextVersion();
        json = { checklist: target, userIds: json };
      }
    }
    else if (key === 'users.all') json = people;
    else if (key === 'checklists.save' || key === 'checklists.create' || key === 'checklists.createFromTemplate') {
      writes.push({ key, input: structuredClone(input) });
      const plan = nextWrite;
      nextWrite = null;
      if (plan?.outcome === 'committed-success') {
        const saved = { ...input.checklist, updatedAt: nextVersion() };
        checklists[checklists.findIndex(item => item.id === saved.id)] = saved;
        plan.started.resolve();
        await plan.release.promise;
        return route.fulfill({ json: saved });
      }
      if (plan) { plan.started.resolve(); await plan.release.promise; }
      if (plan?.outcome === 'failure') return route.fulfill({ status: 503, json: { error: { code: 'unavailable', message: 'Create unavailable. Your details are retained.' } } });
      const source = key === 'checklists.createFromTemplate' ? instantiateTemplate(input.overrides) : { ...input.checklist, updatedAt: nextVersion() };
      const index = checklists.findIndex(item => item.id === source.id);
      if (key === 'checklists.save' && index >= 0) checklists[index] = source;
      else if (index < 0) checklists.push(source);
      json = key === 'checklists.createFromTemplate' ? source.id : checklists.find(item => item.id === source.id);
      if (plan?.outcome === 'commit-failure') return route.fulfill({ status: 503, json: { error: { code: 'unavailable', message: 'Committed response unavailable.' } } });
    }
    else if (key === 'users.availableRoles') json = [role];
    else if (key === 'users.checklistAssignees') {
      if (checklistAssigneeReadFailure) return route.fulfill({ status: 503, json: { error: { code: 'unavailable', message: 'Checklist assignee read unavailable.' } } });
      const target = checklists.find(item => item.id === input.checklistId);
      const ids = [...target.items, ...target.sections.flatMap(section => section.items)].map(item => item.id);
      const items = Object.fromEntries(ids.filter(id => assignments.has(id)).map(id => [id, people.filter(member => member.id === assignments.get(id))]));
      json = input.includeMembers === true ? { members: input.checklistId === 'reuse' ? people.filter(member => roster.has(member.id)) : [user], items } : items;
    }
    else if (key === 'discussion.listActivity' && input.itemId === 'reuse') {
      const events = Array.from({ length: 50 }, (_, index) => ({ type: 'item_completed', details: { label: 'Equipment check ' + (index + 1) }, changes: [{ field: 'checked', before: false, after: true }] }));
      json = { items: [{ id: 'edit', createdAt: now, itemKind: 'checklist', itemId: 'reuse', type: 'checklist_session', actor: { id: user.id, name: 'Craig Reviewer', kind: 'member' }, changes: [], details: { counts: { item_completed: 50 }, events } }], nextCursor: null };
    }
    else if (key === 'discussion.listComments' || key === 'discussion.listActivity') json = { items: [], nextCursor: null };
    else if (key === 'notification-settings.get') json = { workspaceId: 'checklist-workspace', timezone: 'Africa/Johannesburg', dateFormat: 'day-month-year-time', autoArchiveCompletedRequestsDays: 7, autoArchiveReturnedBookingsDays: 7 };
    else if (key === 'streams.getYouTubeConnection' || key === 'streams.getZoomConnection') json = null;
    else if (empty.has(key)) json = [];
    else { missing.add(key); return route.fulfill({ status: 500, json: { error: { code: 'fixture_missing', message: key } } }); }
    return route.fulfill({ json });
  });

  function instantiateTemplate(overrides) {
    const source = { ...structuredClone(template), ...overrides, kind: 'instance', createdAt: now, updatedAt: nextVersion() };
    for (const item of [...source.items, ...source.sections.flatMap(section => section.items)]) item.id = `${source.id}-${item.id}`;
    for (const section of source.sections) section.id = `${source.id}-${section.id}`;
    return source;
  }

  function hold(outcome = 'success') {
    const plan = { outcome, started: Promise.withResolvers(), release: Promise.withResolvers() };
    nextWrite = plan;
    return plan;
  }
  function responseFor(operation) { return response => /\/api\/platform\/checklists$/.test(response.url()) && response.request().postDataJSON().operation === operation; }
  async function openRun(fromTemplate = false) {
    await page.getByRole('button', { name: 'New checklist', exact: true }).click();
    await page.getByRole('menuitem', { name: fromTemplate ? template.name : 'Blank checklist', exact: true }).click();
    const modal = page.getByRole('dialog', { name: fromTemplate ? `New run from “${template.name}”` : 'New blank checklist run', exact: true });
    await modal.getByRole('textbox', { name: 'Checklist name', exact: true }).waitFor();
    return modal;
  }
  async function fill(modal, name) {
    await modal.getByRole('textbox', { name: 'Checklist name', exact: true }).fill(name);
    await modal.getByRole('textbox', { name: 'Checklist description', exact: true }).fill('Draft preparation notes');
  }
  async function assertDraft(modal, name) {
    if (await modal.getByRole('textbox', { name: 'Checklist name', exact: true }).inputValue() !== name || await modal.getByRole('textbox', { name: 'Checklist description', exact: true }).inputValue() !== 'Draft preparation notes') throw new Error('Run form lost its draft');
  }
  async function idle() { await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))); }

  await page.evaluate(() => localStorage.setItem('currentWorkspaceId', 'checklist-workspace'));
  await page.setViewportSize({ width: 1440, height: 1000 });
  for (const [path, title] of [['/checklists', "Couldn't load checklists"], ['/checklists/templates', "Couldn't load checklist templates"]]) {
    listFailures = 1;
    await page.goto(origin + path);
    const alert = page.getByRole('alert').filter({ hasText: title });
    await alert.waitFor();
    if (await page.getByText('No checklist runs', { exact: true }).count() || await page.getByText('No checklist templates', { exact: true }).count()) throw new Error('Collection failure looks empty');
    await alert.getByRole('button', { name: 'Retry', exact: true }).click();
    await page.getByRole('heading', { name: path.endsWith('templates') ? 'Checklist templates' : 'Checklists', exact: true }).waitFor();
    await page.getByText(path.endsWith('templates') ? template.name : run.name, { exact: true }).first().waitFor();
  }

  await page.goto(origin + '/checklists');
  let modal = await openRun();
  await fill(modal, 'Retry blank run');
  const failed = hold('failure');
  const before = writes.length;
  await modal.getByRole('button', { name: 'Create', exact: true }).click();
  await failed.started.promise;
  const pending = modal.getByRole('button', { name: 'Creating…', exact: true });
  if (!(await pending.isDisabled()) || !(await modal.getByRole('textbox', { name: 'Checklist name', exact: true }).isDisabled())) throw new Error('Run form permits changes or duplicate create while pending');
  await pending.evaluate(element => element.click());
  if (writes.length !== before + 1) throw new Error('Pending run created twice');
  failed.release.resolve();
  await modal.getByRole('alert').filter({ hasText: "Couldn't create checklist run" }).waitFor();
  await assertDraft(modal, 'Retry blank run');
  await page.screenshot({ path: 'output/playwright/checklist-run-create-error-desktop.png' });
  await modal.getByRole('button', { name: 'Create', exact: true }).click();
  await modal.waitFor({ state: 'hidden' });
  if (writes.at(-1).input.checklist.id !== writes[before].input.checklist.id) throw new Error('Retry used a new run identity');
  if (checklists.filter(item => item.name === 'Retry blank run').length !== 1) throw new Error('Retry duplicated the run');
  const details = page.getByRole('region', { name: 'Checklist details', exact: true });
  await details.getByText('Retry blank run', { exact: true }).waitFor();

  modal = await openRun();
  await fill(modal, 'Canceled pending run');
  const late = hold();
  await modal.getByRole('button', { name: 'Create', exact: true }).click();
  await late.started.promise;
  await modal.getByRole('button', { name: 'Cancel', exact: true }).click();
  await modal.waitFor({ state: 'hidden' });
  modal = await openRun();
  await fill(modal, 'Newer draft');
  const lateResponse = page.waitForResponse(responseFor('create'));
  late.release.resolve();
  await lateResponse;
  await idle();
  await assertDraft(modal, 'Newer draft');
  if (!(await modal.isVisible()) || await modal.getByRole('alert').count()) throw new Error('Late completion changed the reopened run form');
  if (await details.getByText('Canceled pending run', { exact: true }).count() || !await details.getByText('Retry blank run', { exact: true }).isVisible()) throw new Error('Late completion of a canceled run opened it over the reopened form');
  await modal.getByRole('button', { name: 'Cancel', exact: true }).click();
  await modal.waitFor({ state: 'hidden' });

  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(origin + '/checklists');
  modal = await openRun(true);
  await fill(modal, 'Readback retry run');
  readFailures = 2;
  const templateStart = writes.length;
  await modal.getByRole('button', { name: 'Create', exact: true }).click();
  await modal.getByRole('alert').filter({ hasText: "Couldn't create checklist run" }).waitFor();
  await assertDraft(modal, 'Readback retry run');
  if (await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)) throw new Error('Run failure overflows phone');
  await page.screenshot({ path: 'output/playwright/checklist-run-create-error-phone.png' });
  await modal.getByRole('button', { name: 'Create', exact: true }).click();
  await modal.waitFor({ state: 'hidden' });
  if (writes.at(-1).input.overrides.id !== writes[templateStart].input.overrides.id || checklists.filter(item => item.name === 'Readback retry run').length !== 1) throw new Error('Readback failure created a duplicate run');
  await page.waitForURL(`${origin}/checklists/${writes[templateStart].input.overrides.id}`);

  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto(origin + '/checklists/' + run.id);
  const checkbox = page.getByRole('checkbox', { name: 'Mark Charge batteries complete' });
  const itemLabel = page.getByRole('button', { name: 'Edit Checklist item label: Charge batteries' });
  // Positions are only final once the entrance animations have finished.
  async function settleMotion() {
    await page.evaluate(() => Promise.all(document.getAnimations().filter(animation => Number.isFinite(animation.effect?.getComputedTiming().endTime)).map(animation => animation.finished.catch(() => undefined))));
  }
  async function assertCentered(control, label) {
    await settleMotion();
    const [box, text] = await Promise.all([control.boundingBox(), label.boundingBox()]);
    if (!box || !text || Math.abs(box.y + box.height / 2 - text.y - text.height / 2) > 1) throw new Error('Checklist checkbox and label are misaligned');
  }
  await assertCentered(checkbox, itemLabel);
  await itemLabel.click();
  const editor = page.getByRole('textbox', { name: 'Checklist item label: Charge batteries' });
  await assertCentered(checkbox, editor);
  const rings = await editor.evaluate(input => [input, input.parentElement].filter(node => parseFloat(getComputedStyle(node).outlineWidth) > 0).length);
  if (rings !== 1) throw new Error('An inline edit should have one visible focus outline');
  await editor.press('Escape');
  await page.getByRole('button', { name: 'Edit Checklist description', exact: true }).click();
  const description = page.getByRole('textbox', { name: 'Checklist description', exact: true });
  await description.fill('');
  const clearResponse = page.waitForResponse(responseFor('save'));
  await description.press('Enter');
  await clearResponse;
  if (checklists.find(item => item.id === run.id).description !== '') throw new Error('Optional checklist description did not clear');
  const templateAttempt = hold('commit-failure');
  readFailures = 1;
  const templateButton = page.getByRole('button', { name: 'Save as checklist template', exact: true });
  const templateBefore = writes.length;
  await templateButton.click();
  await templateAttempt.started.promise;
  if (!(await templateButton.isDisabled())) throw new Error('Save as template permits duplicate pending actions');
  await templateButton.evaluate(element => element.click());
  if (writes.length !== templateBefore + 1) throw new Error('Save as template submitted twice');
  templateAttempt.release.resolve();
  await page.getByRole('region', { name: 'Notifications', exact: true }).getByText("Couldn't create checklist template", { exact: true }).waitFor();
  await templateButton.click();
  await page.getByRole('region', { name: 'Notifications', exact: true }).getByText('Checklist template created', { exact: true }).waitFor();
  if (writes.at(-1).input.checklist.id !== writes[templateBefore].input.checklist.id || checklists.filter(item => item.name === run.name + ' Template').length !== 1) throw new Error('Save as template retry duplicated a committed template');
  for (const dismiss of await page.locator('button[aria-label="Dismiss"]').elementHandles()) await dismiss.click();
  const first = hold();
  await page.getByRole('checkbox').nth(0).click();
  await first.started.promise;
  await page.getByRole('checkbox').nth(1).click();
  if (!(await page.evaluate(() => { const event = new Event('beforeunload', { cancelable: true }); window.dispatchEvent(event); return event.defaultPrevented; }))) throw new Error('Queued checklist drafts do not warn before reload');
  const second = hold();
  first.release.resolve();
  await second.started.promise;
  if (!(await page.evaluate(() => { const event = new Event('beforeunload', { cancelable: true }); window.dispatchEvent(event); return event.defaultPrevented; }))) throw new Error('Second queued edit lost its unload guard');
  const secondResponse = page.waitForResponse(responseFor('save'));
  second.release.resolve();
  await secondResponse;
  await idle();
  if (await page.evaluate(() => { const event = new Event('beforeunload', { cancelable: true }); window.dispatchEvent(event); return event.defaultPrevented; })) throw new Error('Saved checklist retains an unnecessary unload warning');
  if (!checklists.find(item => item.id === run.id).items.every(item => item.checked)) throw new Error('Queued completions were lost');
  const toggle = page.getByRole('button', { name: 'Toggle section Before service', exact: true });
  await toggle.click();
  await page.getByRole('button', { name: 'Section actions for Before service', exact: true }).click();
  await page.getByRole('menuitem', { name: 'Add item', exact: true }).click();
  const itemInput = page.getByRole('textbox', { name: 'Checklist item label', exact: true });
  await itemInput.waitFor({ state: 'visible' });
  await idle();
  if (!(await itemInput.evaluate(element => element === document.activeElement)) || await toggle.getAttribute('aria-expanded') !== 'true') throw new Error('Collapsed Add item did not expand and focus its input');
  await itemInput.fill('New section task');
  const added = page.waitForResponse(responseFor('save'));
  await itemInput.press('Enter');
  await added;
  await page.getByRole('button', { name: 'Edit Checklist item label: New section task', exact: true }).waitFor();

  // A normal route return refetches the stale collection while an older save
  // acknowledgement is held. Its later queued item must use the newer metadata.
  const canonicalFirst = hold('committed-success');
  await page.getByRole('checkbox', { name: 'Mark Charge batteries incomplete', exact: true }).click();
  await canonicalFirst.started.promise;
  await page.getByRole('checkbox', { name: 'Mark Check audio incomplete', exact: true }).click();
  const serverIndex = checklists.findIndex(item => item.id === run.id);
  checklists[serverIndex] = { ...checklists[serverIndex], description: 'New canonical notes from another editor', updatedAt: nextVersion() };
  await page.clock.setFixedTime(new Date(Date.now() + 120000));
  await page.getByRole('link', { name: 'Streams', exact: true }).click();
  await page.getByRole('heading', { name: 'Streams', exact: true }).waitFor();
  await page.getByRole('link', { name: 'Checklists', exact: true }).click();
  await page.getByRole('button', { name: /^Production readiness/ }).click();
  await details.getByText('New canonical notes from another editor', { exact: true }).waitFor();
  const canonicalSecond = hold();
  canonicalFirst.release.resolve();
  await canonicalSecond.started.promise;
  if (writes.at(-1).input.checklist.description !== 'New canonical notes from another editor') throw new Error('Queued checklist save overwrote newer observed metadata');
  const canonicalDone = page.waitForResponse(responseFor('save'));
  canonicalSecond.release.resolve();
  await canonicalDone;
  await page.getByRole('button', { name: 'Edit Checklist description', exact: true }).filter({ hasText: 'New canonical notes from another editor' }).waitFor();

  async function switchWorkspace(from, to) {
    await page.getByRole('button', { name: 'Switch workspace. Current workspace: ' + from, exact: true }).click();
    await page.getByRole('menuitem', { name: to, exact: true }).click();
    await page.getByRole('button', { name: 'Account menu for Craig Reviewer. Current workspace: ' + to, exact: true }).waitFor();
    await page.getByRole('button', { name: 'Production', exact: true }).click();
    await page.getByRole('link', { name: 'Checklists', exact: true }).click();
    await page.getByRole('heading', { name: 'Checklists', exact: true }).waitFor();
  }
  for (const recovery of ['Retry changes', 'Discard and reload']) {
    const failure = hold('failure');
    const itemName = recovery === 'Retry changes' ? 'Check audio' : 'Charge batteries';
    await page.getByRole('checkbox', { name: 'Mark ' + itemName + ' complete', exact: true }).click();
    await failure.started.promise;
    failure.release.resolve();
    await page.getByRole('alert').filter({ hasText: "Couldn't save checklist changes" }).waitFor();
    await switchWorkspace('Media team', 'Other team');
    if (await page.getByRole('alert').filter({ hasText: "Couldn't save checklist changes" }).count()) throw new Error('Workspace A draft error leaked into workspace B');
    if (!(await page.evaluate(() => { const event = new Event('beforeunload', { cancelable: true }); window.dispatchEvent(event); return event.defaultPrevented; }))) throw new Error('Inactive workspace draft lost its reload protection');
    await switchWorkspace('Other team', 'Media team');
    await page.getByRole('button', { name: /^Production readiness/ }).click();
    const retainedError = page.getByRole('alert').filter({ hasText: "Couldn't save checklist changes" });
    await retainedError.waitFor();
    if (!(await page.getByRole('checkbox', { name: 'Mark ' + itemName + ' incomplete', exact: true }).isChecked())) throw new Error('Workspace round trip discarded the failed checklist intent');
    if (await retainedError.getByRole('button', { name: 'Retry changes', exact: true }).count() !== 1 || await retainedError.getByRole('button', { name: 'Discard and reload', exact: true }).count() !== 1) throw new Error('Retained checklist draft lost its explicit recovery choices');
    await retainedError.getByRole('button', { name: recovery, exact: true }).click();
    await retainedError.waitFor({ state: 'hidden' });
    await page.getByRole('checkbox', { name: 'Mark ' + itemName + (recovery === 'Retry changes' ? ' incomplete' : ' complete'), exact: true }).waitFor();
  }

  role.can_create = false; role.can_update = false; role.can_delete = false; role.can_manage_roles = false; role.name = 'Viewer';
  const longLabel = 'Verify production readiness and all long checklist instructions remain fully readable on a narrow phone screen without truncating the final words';
  checklists.find(item => item.id === run.id).items[0].label = longLabel;
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(origin + '/checklists/' + run.id);
  await page.getByText(longLabel, { exact: true }).waitFor();
  for (const label of ['Add checklist content','Delete checklist','Delete Charge batteries','Section actions for Before service','Reset checklist','Manage checklist members','Assign members','Edit Checklist name','Edit Checklist description']) if (await page.getByRole('button', { name: label, exact: true }).count()) throw new Error('Viewer exposes mutation control: ' + label);
  if (await page.getByRole('checkbox').count()) throw new Error('Viewer exposes completion checkboxes');
  const dimensions = await page.getByText(longLabel, { exact: true }).evaluate(element => ({ height: element.getBoundingClientRect().height, line: parseFloat(getComputedStyle(element).lineHeight), clipped: element.scrollWidth > element.clientWidth }));
  if (dimensions.height <= dimensions.line || dimensions.clipped || await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)) throw new Error('Read-only checklist instructions are clipped');
  await page.screenshot({ path: 'output/playwright/checklist-viewer-phone.png' });
  await page.goto(origin + '/checklists');
  await page.getByRole('heading', { name: 'Checklists', exact: true }).waitFor();
  if (await page.getByRole('button', { name: 'New checklist', exact: true }).count()) throw new Error('Viewer exposes new checklist');
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.getByRole('button', { name: /^Production readiness/ }).click();
  await page.getByRole('button', { name: 'Close checklist', exact: true }).waitFor();
  if (await page.getByRole('checkbox').count() || await page.getByRole('button', { name: 'Delete checklist', exact: true }).count()) throw new Error('Viewer drawer exposes checklist mutation controls');
  await page.screenshot({ path: 'output/playwright/checklist-viewer-desktop.png' });

  const shots = 'output/quality/workflow/linked';
  const otherRun = { ...structuredClone(run), id: 'another-run', name: 'Media equipment', items: [{ id: 'reserve-tripod', label: 'Reserve tripod', checked: false }], sections: [] };
  checklists.push(otherRun);
  assignments.set('reserve-tripod', user.id);
  await page.setViewportSize({ width: 360, height: 800 });
  await page.goto(origin + '/checklists');
  await page.getByRole('button', { name: 'My checklist items', exact: true }).click();
  await page.getByText('Reserve tripod', { exact: true }).waitFor();
  if (await page.getByRole('checkbox').count()) throw new Error('Viewer can complete items from the personal view');
  await page.screenshot({ path: `${shots}/my-checklist-items-viewer-phone.png` });

  role.can_create = true; role.can_update = true; role.can_delete = true; role.can_manage_roles = true; role.name = 'Admin';
  pendingChecklistList = Promise.withResolvers();
  await page.goto(origin + '/requests/' + request.id);
  const linkedWorkLoading = page.getByRole('status').filter({ hasText: 'Loading linked work' });
  await linkedWorkLoading.waitFor();
  if (await page.getByLabel('Link existing work', { exact: true }).count()) throw new Error('Linked work picker appeared before its data arrived');
  await page.setViewportSize({ width: 320, height: 800 });
  if (await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)) throw new Error('Linked work loading state overflows a 320px phone');
  await page.setViewportSize({ width: 360, height: 800 });
  pendingChecklistList.resolve();
  pendingChecklistList = null;
  const pendingPicker = page.getByLabel('Link existing work', { exact: true });
  await pendingPicker.waitFor();
  if (await pendingPicker.isDisabled()) throw new Error('Linked work picker remained disabled after its data arrived');
  async function openLinkedChecklist() {
    await page.getByRole('button', { name: 'Create linked work', exact: true }).click();
    await page.getByRole('menuitem', { name: 'Create checklist', exact: true }).click();
    const dialog = page.getByRole('dialog', { name: 'New linked checklist', exact: true });
    await dialog.getByRole('textbox', { name: 'Checklist name' }).waitFor();
    return dialog;
  }
  let linkedForm = await openLinkedChecklist();
  const templateField = linkedForm.getByRole('combobox', { name: 'Start from' });
  await templateField.click();
  await page.getByRole('option', { name: template.name, exact: true }).click();
  if (await linkedForm.getByRole('textbox', { name: 'Checklist name' }).inputValue() !== request.title) throw new Error('Linked form lost request title prefill');
  await fill(linkedForm, 'Sunday opening checklist');
  await page.screenshot({ path: `${shots}/linked-template-phone.png` });
  const linkedPlan = hold('commit-failure');
  const linkedStart = writes.length;
  await linkedForm.getByRole('button', { name: 'Create', exact: true }).click();
  await linkedPlan.started.promise;
  readFailures = 1;
  linkedPlan.release.resolve();
  await linkedForm.getByRole('alert').filter({ hasText: "Couldn't create checklist run" }).waitFor();
  await assertDraft(linkedForm, 'Sunday opening checklist');
  if (!await templateField.isDisabled()) throw new Error('An ambiguous retry allows the selected template to change');
  await linkedForm.getByRole('button', { name: 'Create', exact: true }).click();
  await linkedForm.waitFor({ state: 'hidden' });
  const linkedWrites = writes.slice(linkedStart);
  const templateRunId = linkedWrites[0].input.overrides.id;
  if (linkedWrites.length !== 2 || linkedWrites.some(write => write.key !== 'checklists.createFromTemplate' || write.input.overrides.id !== templateRunId || write.input.overrides.requestId !== request.id) || checklists.filter(item => item.name === 'Sunday opening checklist').length !== 1) throw new Error('Linked template retry changed identity, link, or source');
  await page.getByText('Checklist · 0 of 3 complete', { exact: true }).waitFor();

  await page.setViewportSize({ width: 1440, height: 1000 });
  linkedForm = await openLinkedChecklist();
  await fill(linkedForm, 'Blank Sunday follow-up');
  await linkedForm.getByRole('button', { name: 'Create', exact: true }).click();
  await linkedForm.waitFor({ state: 'hidden' });
  const blank = checklists.find(item => item.name === 'Blank Sunday follow-up');
  if (blank?.requestId !== request.id || blank.items.length) throw new Error('Blank checklist was not created with the request link');
  await page.getByText('Checklist · No items', { exact: true }).waitFor();
  await page.screenshot({ path: `${shots}/linked-work-before-desktop.png` });

  const linkedRun = checklists.find(item => item.id === templateRunId);
  const longItem = linkedRun.sections[0].items[0];
  longItem.label = 'Prepare the production stage and verify that every microphone and rehearsal cue is ready before opening the doors';
  assignments.set(longItem.id, user.id);
  assignments.set(linkedRun.items[1].id, 'other-member');
  assignments.set(linkedRun.items[0].id, user.id);
  linkedRun.items[0].checked = true;
  assignmentListFailure = true;
  await page.goto(origin + '/checklists?view=mine');
  const assignmentError = page.getByRole('alert').filter({ hasText: "Couldn't load your checklist items" });
  await assignmentError.waitFor();
  assignmentListFailure = false;
  await assignmentError.getByRole('button', { name: 'Retry', exact: true }).click();
  const complete = page.getByRole('checkbox', { name: longItem.label, exact: true });
  await complete.waitFor();
  if (await page.getByRole('checkbox').count() !== 2) throw new Error('Personal view included completed or another member’s items');
  await page.getByRole('link', { name: linkedRun.name, exact: true }).waitFor();
  await page.getByRole('link', { name: otherRun.name, exact: true }).waitFor();
  await assertCentered(complete, page.getByText(longItem.label, { exact: true }));
  await page.screenshot({ path: `${shots}/my-checklist-items-desktop.png` });
  await page.setViewportSize({ width: 360, height: 800 });
  await assertCentered(complete, page.getByText(longItem.label, { exact: true }));
  await page.screenshot({ path: `${shots}/my-checklist-items-phone.png` });
  if (await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)) throw new Error('Personal view overflows on a 360px phone');
  await complete.press('Space');
  await complete.waitFor({ state: 'hidden' });
  const previousItem = page.getByRole('checkbox', { name: 'Reserve tripod', exact: true });
  await previousItem.waitFor();
  if (!(await previousItem.evaluate(element => document.activeElement === element))) throw new Error('Completing the last item did not focus the previous unfinished item');

  // Navigate through a run link and change a current-user assignment through the editable detail UI.
  await page.setViewportSize({ width: 1440, height: 1000 });
  checklistAssigneeReadFailure = true;
  await page.getByRole('link', { name: otherRun.name, exact: true }).click();
  const assigneeLoadError = page.getByRole('alert').filter({ hasText: "Couldn't load checklist assignees" });
  await assigneeLoadError.waitFor();
  const assignMembers = page.getByRole('button', { name: 'Assign members', exact: true }).first();
  if (await assignMembers.isEnabled()) throw new Error('Checklist assignment stayed editable while its member list was unavailable');
  checklistAssigneeReadFailure = false;
  await assigneeLoadError.getByRole('button', { name: 'Retry', exact: true }).click();
  await assigneeLoadError.waitFor({ state: 'hidden' });
  await assignMembers.waitFor({ state: 'visible' });
  if (!(await assignMembers.isEnabled())) throw new Error('Checklist assignment stayed disabled after its member list recovered');
  await page.getByRole('button', { name: 'Assign members', exact: true }).click();
  await page.getByRole('button', { name: /Remove Craig Reviewer/ }).click();
  await page.getByRole('button', { name: /Remove Craig Reviewer/ }).waitFor({ state: 'hidden' });
  checklistAssigneeWriteFailure = true;
  heldAssignment = Promise.withResolvers();
  const availableMember = page.getByRole('button', { name: 'Craig Reviewer', exact: true });
  await availableMember.click();
  try {
    const pendingRemove = page.getByRole('button', { name: 'Remove Craig Reviewer' });
    await pendingRemove.waitFor();
    if (!await pendingRemove.isDisabled()) throw new Error('Checklist allowed conflicting writes for a pending member');
  } finally {
    heldAssignment.resolve();
    heldAssignment = null;
  }
  const assignmentFailure = page.getByRole('region', { name: 'Notifications' }).getByText("Couldn't add assignee", { exact: true });
  await assignmentFailure.waitFor();
  await availableMember.waitFor();
  await page.getByRole('region', { name: 'Notifications' }).getByRole('button', { name: 'Retry', exact: true }).waitFor();
  checklistAssigneeWriteFailure = false;
  const writesBeforePermissionLoss = assigneeWrites.length;
  role.can_create = false;
  await page.evaluate(() => window.dispatchEvent(new Event('focus')));
  await assignmentFailure.waitFor({ state: 'hidden' });
  if (assigneeWrites.length !== writesBeforePermissionLoss || assignments.has('reserve-tripod')) throw new Error('A stale checklist assignee retry wrote after add permission was revoked.');
  role.can_create = true;
  await page.evaluate(() => window.dispatchEvent(new Event('focus')));
  await page.getByRole('button', { name: /Craig Reviewer$/ }).waitFor();
  await page.getByRole('button', { name: /Craig Reviewer$/ }).click();
  await page.getByRole('button', { name: /Remove Craig Reviewer/ }).waitFor();
  await page.getByRole('button', { name: /Remove Craig Reviewer/ }).click();
  await page.getByRole('button', { name: /Remove Craig Reviewer/ }).waitFor({ state: 'hidden' });
  await page.keyboard.press('Escape');
  await page.getByRole('link', { name: 'Back', exact: true }).click();
  await page.getByText('No unfinished items assigned to you', { exact: true }).waitFor();
  await page.goto(origin + '/requests/' + request.id);
  await page.getByText('Checklist · 2 of 3 complete', { exact: true }).waitFor();
  await page.screenshot({ path: `${shots}/linked-work-after-desktop.png` });
  if (!checklists.find(item => item.id === templateRunId).sections[0].items[0].checked) throw new Error('Personal completion was not persisted');
  await page.getByRole('link', { name: /^Sunday opening checklist/ }).click();
  const linkedCompletion = page.getByRole('checkbox', { name: 'Mark Check audio complete', exact: true });
  await Promise.all([page.waitForResponse(responseFor('save')), linkedCompletion.click()]);
  await page.getByRole('link', { name: 'Back', exact: true }).click();
  await page.getByText('Checklist · 3 of 3 complete', { exact: true }).waitFor();

  // Use a run with both loose items and sections, just as on a recurring duty list.
  const reuse = { ...structuredClone(run), id: 'reuse', name: 'Equipment booking run', items: [{ id: 'cords', label: 'Pack extension cords', checked: true }, { id: 'camera', label: 'Return camera', checked: false }], sections: [{ id: 'returns', name: 'After service', items: [{ id: 'keys', label: 'Hand over keys', checked: true }] }, { id: 'audit', name: 'Stock check', items: [] }] };
  checklists.push(reuse);
  assignments.set('section-item', user.id);
  function latestRun() { return checklists.find(item => item.id === reuse.id); }
  function button(name) { return page.getByRole('button', { name, exact: true }); }
  async function writeAndClick(operation, control) {
    await Promise.all([page.waitForResponse(responseFor(operation)), control.click()]);
  }
  async function resetChecklist(label, operation) {
    await button('Reset checklist').click();
    await page.getByRole('menuitem', { name: label }).click();
    await writeAndClick(operation, page.getByRole('alertdialog').getByRole('button', { name: label }));
    await page.getByRole('alertdialog').waitFor({ state: 'hidden' });
  }
  await page.setViewportSize({ width: 1280, height: 860 });
  await page.goto(origin + '/checklists/' + reuse.id);
  const manageMembers = button('Manage checklist members');
  await manageMembers.click();
  await writeAndClick('addMember', button('Craig Reviewer'));
  await button('Remove Craig Reviewer').waitFor();
  await page.keyboard.press('Escape');
  await button('Remove Craig Reviewer').waitFor({ state: 'hidden' });
  await button('Assign members').first().click();
  const preferred = await button('Craig Reviewer').boundingBox();
  const other = await button('Ada Helper').boundingBox();
  if (!preferred || !other || preferred.y >= other.y) throw new Error('Checklist members should precede other workspace members');
  await writeAndClick('addAssignee', button('Ada Helper'));
  await button('Remove Ada Helper').waitFor();
  await page.keyboard.press('Escape');
  await button('Remove Ada Helper').waitFor({ state: 'hidden' });
  await manageMembers.click();
  await button('Remove Ada Helper').waitFor();
  await button('Remove Craig Reviewer').waitFor();
  await page.keyboard.press('Escape');
  await button('Remove Craig Reviewer').waitFor({ state: 'hidden' });
  await resetChecklist('Uncheck all items', 'save');
  if (latestRun().items.some(item => item.checked) || latestRun().sections[0].items[0].checked || assignments.get('cords') !== teammate.id) throw new Error('Unchecking changed the wrong checklist data');
  await writeAndClick('save', page.getByRole('checkbox', { name: 'Mark Return camera complete' }));
  await resetChecklist('Clear item assignments', 'clearAssignments');
  if (assignments.has('cords') || !latestRun().items[1].checked || !assignments.has('section-item')) throw new Error('Clearing assignments should affect only this run and preserve checkmarks');
  if (!editSessions[0] || new Set(editSessions).size !== 1) throw new Error('Expected one editing session for membership, assignments, and checks');
  await page.reload();
  await manageMembers.click();
  await button('Remove Ada Helper').waitFor();
  await writeAndClick('removeMember', button('Remove Craig Reviewer'));
  await button('Remove Craig Reviewer').waitFor({ state: 'hidden' });
  await page.keyboard.press('Escape');
  await button('Remove Ada Helper').waitFor({ state: 'hidden' });
  if (!editSessions.at(-1) || editSessions.at(-1) === editSessions[0]) throw new Error('Reopening a checklist should start a new activity session');
  await button('Assign members').first().click();
  await writeAndClick('addAssignee', button('Ada Helper'));
  await button('Remove Ada Helper').waitFor();
  await page.keyboard.press('Escape');
  await button('Remove Ada Helper').waitFor({ state: 'hidden' });
  await resetChecklist('Reset checklist', 'resetRun');
  await page.getByRole('checkbox', { name: 'Mark Return camera complete' }).waitFor();
  if (assignments.has('cords') || !roster.has(teammate.id) || latestRun().items[1].checked || latestRun().sections.length !== 2) throw new Error('Full reset should clear progress and assignments together and keep members and sections');
  await button('Add checklist content').click();
  await page.getByRole('menuitem', { name: 'Section', exact: true }).click();
  const sectionName = page.getByRole('textbox', { name: 'Checklist section name' });
  await sectionName.fill('Transport');
  await Promise.all([page.waitForResponse(responseFor('save')), sectionName.press('Enter')]);
  await button('Section actions for Transport').click();
  await page.getByRole('menuitem', { name: 'Add item', exact: true }).click();
  const entry = page.getByRole('textbox', { name: 'Checklist item label', exact: true });
  for (const label of ['Load van', 'Return keys']) {
    await entry.fill(label);
    await Promise.all([page.waitForResponse(responseFor('save')), entry.press('Enter')]);
  }
  await entry.press('Escape');
  if (latestRun().sections.at(-1).items.map(item => item.label).join() !== 'Load van,Return keys') throw new Error('Repeated item entry missed the new section');
  const history = button('View 50 changes');
  await history.waitFor();
  if (await page.getByText('Completed Equipment check 50').isVisible()) throw new Error('Session details should start collapsed');
  await history.click();
  await page.getByText('Completed Equipment check 50').waitFor();
  await history.click();

  // A tap edits, a sustained press drags and a quick swipe scrolls.
  await page.reload();
  await page.setViewportSize({width: 375, height: 780});
  const card = button('Edit Checklist item label: Pack extension cords');
  const dest = button('Edit Checklist item label: Return camera');
  await card.waitFor();
  const cdp = await page.context().newCDPSession(page);
  try {
    await cdp.send('Emulation.setTouchEmulationEnabled', {enabled: true});
    await idle();
    const from = await card.boundingBox();
    const to = await dest.boundingBox();
    const x = from.x + 22;
    const y = from.y + from.height / 2;
    async function gesture(type, atY) {
      await cdp.send('Input.dispatchTouchEvent', {type, touchPoints: type === 'touchEnd' ? [] : [{ x, y: atY }]});
    }
    await gesture('touchStart', y);
    await gesture('touchEnd');
    const editable = page.getByRole('textbox', {name: 'Checklist item label: Pack extension cords'});
    await editable.waitFor();
    await editable.press('Escape');
    await idle();
    await gesture('touchStart', y);
    await page.getByRole('status').filter({hasText:/Moving over a checklist/}).waitFor({state:'attached',timeout:2500});
    await gesture('touchMove', to.y + to.height / 2);
    await idle();
    await Promise.all([page.waitForResponse(responseFor('save'),{timeout:3500}), gesture('touchEnd')]);
    if (latestRun().items[1].id !== 'cords') throw new Error('Touch drag did not persist');
    const beforeSwipe = writes.length;
    await idle();
    await gesture('touchStart', y);
    for (let offset = 10; offset <= 120; offset += 10) await gesture('touchMove', y - offset);
    await gesture('touchEnd');
    await idle();
    if (writes.length !== beforeSwipe || await page.getByRole('status').filter({hasText:/Moving over a checklist/}).count()) throw new Error('Ordinary scrolling triggered a reorder');
  } finally {
    await cdp.send('Emulation.setTouchEmulationEnabled', {enabled: false});
    await cdp.detach();
  }
  await page.setViewportSize({ width: 1280, height: 860 });
  await Promise.all([page.waitForResponse(responseFor('save')), card.press('Alt+ArrowUp')]);
  await page.reload();
  const rowLabel = button('Edit Checklist item label: Pack extension cords');
  const afterService = button('Toggle section After service');
  await rowLabel.waitFor();
  if (await page.getByRole('button', { name: /^Reorder / }).count() || await button('Add item').count() || await button('Add section').count()) throw new Error('The checklist still exposes handles or duplicate footer buttons');
  const checkboxCenter = await page.getByRole('checkbox', { name: /Mark Pack extension cords/ }).boundingBox();
  const arrow = await afterService.locator('svg').boundingBox();
  if (!checkboxCenter || !arrow || Math.abs(checkboxCenter.x + checkboxCenter.width / 2 - arrow.x - arrow.width / 2) > 1) throw new Error('Accordion chevron and checkboxes are misaligned');
  await Promise.all([page.waitForResponse(responseFor('save')), rowLabel.press('Alt+ArrowDown')]);
  if (latestRun().items[1].id !== 'cords') throw new Error('Keyboard did not move the item down');
  await Promise.all([page.waitForResponse(responseFor('save')), afterService.press('Alt+ArrowDown')]);
  if (latestRun().sections[1].id !== 'returns') throw new Error('Keyboard did not move the section down');
  async function dragRow(source, target) {
    const from = await source.boundingBox();
    const to = await target.boundingBox();
    await page.mouse.move(from.x + 20, from.y + from.height / 2);
    await page.mouse.down();
    await page.mouse.move(from.x + 20, from.y + from.height / 2 + 10);
    await idle();
    await page.mouse.move(to.x + 30, to.y + to.height / 2, { steps: 9 });
    await idle();
    await Promise.all([page.waitForResponse(responseFor('save')), page.mouse.up()]);
  }
  await dragRow(rowLabel, button('Edit Checklist item label: Hand over keys'));
  if (latestRun().sections[1].items[0].id !== 'cords' || await page.getByRole('textbox', { name: /Pack extension cords/ }).count()) throw new Error('Dragging between sections should insert before the target without editing');
  await idle();
  await dragRow(afterService, button('Toggle section Stock check'));
  if (latestRun().sections[0].id !== 'returns' || await afterService.getAttribute('aria-expanded') !== 'true') throw new Error('Dragging a section toggled it or failed to persist its order');

  // At the initial phone snap the lower part of the drawer is offscreen.
  // Reaching the bottom of a long menu must expose the actual last action.
  for (let index = 0; index < 20; index++) checklists.push({ ...template, id: 'extra-' + index, name: 'Template ' + index });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(origin + '/checklists');
  await page.getByRole('button', { name: 'New checklist', exact: true }).click();
  const lastOption = page.getByRole('menuitem', { name: 'Manage checklist templates', exact: true });
  await lastOption.scrollIntoViewIfNeeded();
  const bounds = await lastOption.boundingBox();
  if (!bounds || bounds.y + bounds.height > page.viewportSize().height + 1) throw new Error('Last mobile menu item is clipped at maximum scroll');
  const touch = await page.context().newCDPSession(page);
  try {
    await touch.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: bounds.x + bounds.width / 2, y: bounds.y + bounds.height / 2 }] });
    await touch.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await page.waitForURL(origin + '/checklists/templates');
  } finally { await touch.detach(); }

  if (missing.size || errors.length) throw new Error(JSON.stringify({ missing: [...missing], errors }));
  return { passed: true, scenarios: ['runs/templates load retry','blank create503 draft retry','pending duplicate guard','cancel/reopen late completion','template committed ID/read503 retry','optional description clear','Save as template ambiguous retry','queued edits unload warning','collapsed Add item focus','viewer phone/detail/drawer controls and wrapping','newer canonical read beats held acknowledgement','workspace round trip retains draft with retry/discard','linked blank and template creation with stable retry and completion progress','personal checklist view, permission-revoked assignee retry, and read-only access', 'preferred members, automatic enrollment, combined and independent resets, repeated entry, expandable sessions, mouse, touch and keyboard reordering'], writes: writes.length };
}
