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
  const writes = [];
  const missing = new Set();
  const errors = [];
  let listFailures = 0;
  let readFailures = 0;
  let nextWrite = null;
  const empty = new Set(['equipment.list','bookings.list','requests.list','requests.listArchived','requests.listAssignedIds', 'requests.listAssignees','requests.listCategories','venues.list','venues.listEvents','venueBookings.list','streams.list','streams.listZoomMeetings','overview.scheduledMessages','users.all','users.requestAssignees','users.withRoles','users.invitations','users.memberTypes','broadcasts.list','telegram.listGroups','notification-settings.templates','notification-settings.telegramGroups']);
  page.removeAllListeners('pageerror');
  page.on('pageerror', error => errors.push(error.message));
  await page.unroute('**/api/**');
  await page.route('**/api/**', async route => {
    const path = new URL(route.request().url()).pathname;
    if (path === '/api/auth/get-session') return route.fulfill({ json: { session: { id: 'checklist-session', userId: user.id, expiresAt: '2099-01-01T00:00:00Z' }, user } });
    if (!path.startsWith('/api/platform/')) { missing.add(path); return route.fulfill({ status: 404, json: { error: { code: 'fixture_missing', message: path } } }); }
    const { operation, input } = route.request().postDataJSON();
    const key = `${path.split('/').pop()}.${operation}`;
    let json;
    if (key === 'users.getProfile') json = { ...user, avatarUrl: null, telegramChatId: null, currentDuty: null, statusMessage: null };
    else if (key === 'users.getPreferences') json = { defaultCalendarView: 'week', overviewItemKinds: ['request','equipment','venue','stream','message'] };
    else if (key === 'workspaces.directory') json = { workspaces: [{ id: 'checklist-workspace', name: 'Media team', slug: 'media-team', description: null }, { id: 'checklist-other', name: 'Other team', slug: 'other-team', description: null }], memberships: [{ workspaceId: 'checklist-workspace', userId: user.id, role }, { workspaceId: 'checklist-other', userId: user.id, role }] };
    else if (key === 'dailyQuotes.getDaily') json = { quote: null, date: '2026-11-18', timezone: 'Africa/Johannesburg', overridden: false };
    else if (key === 'checklists.list') {
      if (listFailures-- > 0) return route.fulfill({ status: 503, json: { error: { code: 'unavailable', message: 'Collection unavailable. Try again.' } } });
      json = route.request().headers()['x-moc-workspace'] === 'checklist-other' ? [] : checklists;
    }
    else if (key === 'checklists.getById') {
      if (readFailures-- > 0) return route.fulfill({ status: 503, json: { error: { code: 'unavailable', message: 'Created run readback unavailable.' } } });
      json = checklists.find(item => item.id === input.id) ?? null;
    }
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
      const source = key === 'checklists.createFromTemplate' ? { ...structuredClone(template), ...input.overrides, kind: 'instance', createdAt: now, updatedAt: nextVersion() } : { ...input.checklist, updatedAt: nextVersion() };
      const index = checklists.findIndex(item => item.id === source.id);
      if (key === 'checklists.save' && index >= 0) checklists[index] = source;
      else if (index < 0) checklists.push(source);
      json = key === 'checklists.createFromTemplate' ? source.id : checklists.find(item => item.id === source.id);
      if (plan?.outcome === 'commit-failure') return route.fulfill({ status: 503, json: { error: { code: 'unavailable', message: 'Committed response unavailable.' } } });
    }
    else if (key === 'users.availableRoles') json = [role];
    else if (key === 'users.checklistAssignees') json = {};
    else if (key === 'discussion.listComments' || key === 'discussion.listActivity') json = { items: [], nextCursor: null };
    else if (key === 'notification-settings.get') json = { workspaceId: 'checklist-workspace', timezone: 'Africa/Johannesburg', dateFormat: 'day-month-year-time', autoArchiveCompletedRequestsDays: 7, autoArchiveReturnedBookingsDays: 7 };
    else if (key === 'notification-settings.destinationReviews') json = { items: [], nextCursor: null };
    else if (key === 'streams.getYouTubeConnection' || key === 'streams.getZoomConnection') json = null;
    else if (empty.has(key)) json = [];
    else { missing.add(key); return route.fulfill({ status: 500, json: { error: { code: 'fixture_missing', message: key } } }); }
    return route.fulfill({ json });
  });

  function hold(outcome = 'success') {
    const plan = { outcome, started: Promise.withResolvers(), release: Promise.withResolvers() };
    nextWrite = plan;
    return plan;
  }
  function responseFor(operation) { return response => /\/api\/platform\/checklists$/.test(response.url()) && response.request().postDataJSON().operation === operation; }
  async function openRun(fromTemplate = false) {
    await page.getByRole('button', { name: 'Create checklist', exact: true }).click();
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
  for (const [path, title] of [['/checklists', 'Could not load checklists'], ['/checklists/templates', 'Could not load checklist templates']]) {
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
  await modal.getByRole('alert').filter({ hasText: 'Failed to create checklist run' }).waitFor();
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
  await modal.getByRole('alert').filter({ hasText: 'Failed to create checklist run' }).waitFor();
  await assertDraft(modal, 'Readback retry run');
  if (await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)) throw new Error('Run failure overflows phone');
  await page.screenshot({ path: 'output/playwright/checklist-run-create-error-phone.png' });
  await modal.getByRole('button', { name: 'Create', exact: true }).click();
  await modal.waitFor({ state: 'hidden' });
  if (writes.at(-1).input.overrides.id !== writes[templateStart].input.overrides.id || checklists.filter(item => item.name === 'Readback retry run').length !== 1) throw new Error('Readback failure created a duplicate run');
  await page.waitForURL(`${origin}/checklists/${writes[templateStart].input.overrides.id}`);

  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto(origin + '/checklists/' + run.id);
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
  await page.getByRole('region', { name: 'Notifications', exact: true }).getByText('Failed to create checklist template', { exact: true }).waitFor();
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
  await page.getByRole('button', { name: 'Add item', exact: true }).click();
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
  await page.getByText('New canonical notes from another editor', { exact: true }).first().waitFor();
  await page.getByRole('button', { name: /^Production readiness/ }).click();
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
    await page.getByRole('alert').filter({ hasText: 'Checklist changes couldn’t be saved' }).waitFor();
    await switchWorkspace('Media team', 'Other team');
    if (await page.getByRole('alert').filter({ hasText: 'Checklist changes couldn’t be saved' }).count()) throw new Error('Workspace A draft error leaked into workspace B');
    if (!(await page.evaluate(() => { const event = new Event('beforeunload', { cancelable: true }); window.dispatchEvent(event); return event.defaultPrevented; }))) throw new Error('Inactive workspace draft lost its reload protection');
    await switchWorkspace('Other team', 'Media team');
    await page.getByRole('button', { name: /^Production readiness/ }).click();
    const retainedError = page.getByRole('alert').filter({ hasText: 'Checklist changes couldn’t be saved' });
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
  for (const label of ['Add checklist content','Delete checklist','Delete item','Delete section','Assign members','Edit Checklist name','Edit Checklist description']) if (await page.getByRole('button', { name: label, exact: true }).count()) throw new Error('Viewer exposes mutation control: ' + label);
  if (await page.getByRole('checkbox').count()) throw new Error('Viewer exposes completion checkboxes');
  const dimensions = await page.getByText(longLabel, { exact: true }).evaluate(element => ({ height: element.getBoundingClientRect().height, line: parseFloat(getComputedStyle(element).lineHeight), clipped: element.scrollWidth > element.clientWidth }));
  if (dimensions.height <= dimensions.line || dimensions.clipped || await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)) throw new Error('Read-only checklist instructions are clipped');
  await page.screenshot({ path: 'output/playwright/checklist-viewer-phone.png' });
  await page.goto(origin + '/checklists');
  await page.getByRole('heading', { name: 'Checklists', exact: true }).waitFor();
  if (await page.getByRole('button', { name: 'Create checklist', exact: true }).count()) throw new Error('Viewer exposes create checklist');
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.getByRole('button', { name: /^Production readiness/ }).click();
  await page.getByRole('button', { name: 'Close checklist', exact: true }).waitFor();
  if (await page.getByRole('checkbox').count() || await page.getByRole('button', { name: 'Delete checklist', exact: true }).count()) throw new Error('Viewer drawer exposes checklist mutation controls');
  await page.screenshot({ path: 'output/playwright/checklist-viewer-desktop.png' });
  if (missing.size || errors.length) throw new Error(JSON.stringify({ missing: [...missing], errors }));
  return { passed: true, scenarios: ['runs/templates load retry','blank create503 draft retry','pending duplicate guard','cancel/reopen late completion','template committed ID/read503 retry','optional description clear','Save as template ambiguous retry','queued edits unload warning','collapsed Add item focus','viewer phone/detail/drawer controls and wrapping','newer canonical read beats held acknowledgement','workspace round trip retains draft with retry/discard'], writes: writes.length };
}
