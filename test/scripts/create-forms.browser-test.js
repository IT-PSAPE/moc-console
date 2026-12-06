// Run against the isolated console production preview. Every API call is fixture-only.
async (page) => {
  const origin = new URL(page.url()).origin;
  if (!/^http:\/\/127\.0\.0\.1:\d+$/.test(origin)) throw new Error('Use an isolated loopback preview.');
  const user = { id: 'create-user', email: 'create@example.test', name: 'Craig', surname: 'Reviewer', emailVerified: true, image: null };
  const role = { id: 'create-admin', name: 'Admin', can_create: true, can_read: true, can_update: true, can_delete: true, can_manage_roles: true };
  const equipment = [];
  const checklists = [];
  const writes = [];
  const receipts = new Set();
  const unavailableReads = new Set();
  const missing = new Set();
  const errors = [];
  const completed = [];
  let phase = 'initializing';
  const empty = new Set(['requests.list','requests.listArchived','requests.listAssignedIds', 'requests.listAssignees','requests.listCategories','venues.list','venues.listEvents','venueBookings.list','streams.list','streams.listZoomMeetings','overview.scheduledMessages','users.all','users.requestAssignees','users.withRoles','users.invitations','users.memberTypes','bookings.list','broadcasts.list','telegram.listGroups','notification-settings.templates','notification-settings.telegramGroups']);
  let nextWrite = null;
  page.removeAllListeners('pageerror');
  page.on('pageerror', error => errors.push(error.message));
  await page.unroute('**/api/**');
  await page.context().unroute('**/api/**');
  await page.context().route('**/api/**', async route => {
    const path = new URL(route.request().url()).pathname;
    if (path === '/api/auth/get-session') return route.fulfill({ json: { session: { id: 'create-session', userId: user.id, expiresAt: '2099-01-01T00:00:00Z' }, user } });
    if (!path.startsWith('/api/platform/')) { missing.add(path); return route.fulfill({ status: 404, json: { error: { code: 'fixture_missing', message: path } } }); }
    const { operation, input } = route.request().postDataJSON();
    const key = `${path.split('/').pop()}.${operation}`;
    let json;
    if (key === 'users.getProfile') json = { ...user, avatarUrl: null, telegramChatId: null, currentDuty: null, statusMessage: null };
    else if (key === 'users.getPreferences') json = { defaultCalendarView: 'week', overviewItemKinds: ['request','equipment','venue','stream','message'] };
    else if (key === 'workspaces.directory') json = { workspaces: [{ id: 'create-workspace', name: 'Media team', slug: 'media-team', description: null }], memberships: [{ workspaceId: 'create-workspace', userId: user.id, role }] };
    else if (key === 'dailyQuotes.getDaily') json = { quote: null, date: '2026-11-18', timezone: 'Africa/Johannesburg', overridden: false };
    else if (key === 'equipment.list') json = equipment;
    else if (key === 'checklists.list') json = checklists;
    else if (key === 'equipment.getById' || key === 'checklists.getById') {
      if (unavailableReads.delete(input.id)) return route.fulfill({ status: 503, json: { error: { code: 'unavailable', message: 'Readback temporarily unavailable' } } });
      json = (key === 'equipment.getById' ? equipment : checklists).find(item => item.id === input.id) ?? null;
    }
    else if (key === 'equipment.create' || key === 'checklists.create') {
      writes.push({ key, input });
      const plan = nextWrite;
      nextWrite = null;
      if (plan) { plan.started.resolve(); await plan.release.promise; }
      if (plan?.outcome === 'failure') return route.fulfill({ status: 503, json: { error: { code: 'unavailable', message: 'Please retry these details.' } } });
      const draft = input.equipment ?? input.checklist;
      const records = key === 'equipment.create' ? equipment : checklists;
      if (receipts.has(draft.id)) {
        json = records.find(item => item.id === draft.id);
        if (!json) return route.fulfill({ status: 409, json: { error: { code: 'creation_removed', message: 'This record was already created and has since been removed. Start a new form to create it again.' } } });
      } else {
        json = { ...draft, updatedAt: new Date().toISOString() };
        records.push(json);
        receipts.add(json.id);
      }
      if (plan?.outcome.startsWith('lost')) {
        if (plan.outcome === 'lost-unreadable') unavailableReads.add(json.id);
        return route.fulfill({ status: 503, json: { error: { code: 'unavailable', message: 'The creation response was lost.' } } });
      }
    }
    else if (key === 'users.availableRoles') json = [role];
    else if (key === 'users.checklistAssignees') json = {};
    else if (key === 'discussion.listComments' || key === 'discussion.listActivity') json = { items: [], nextCursor: null };
    else if (key === 'notification-settings.get') json = { workspaceId: 'create-workspace', timezone: 'Africa/Johannesburg', dateFormat: 'day-month-year-time', autoArchiveCompletedRequestsDays: 7, autoArchiveReturnedBookingsDays: 7 };
    else if (key === 'notification-settings.destinationReviews') json = { items: [], nextCursor: null };
    else if (key === 'streams.getYouTubeConnection' || key === 'streams.getZoomConnection') json = null;
    else if (empty.has(key)) json = [];
    else { missing.add(key); return route.fulfill({ status: 500, json: { error: { code: 'fixture_missing', message: key } } }); }
    return route.fulfill({ json });
  });

  function holdWrite(outcome) {
    const plan = { outcome, started: Promise.withResolvers(), release: Promise.withResolvers() };
    nextWrite = plan;
    return plan;
  }

  function checkpoint(form, phone, step) {
    phase = `${form.name}/${phone ? 'phone' : 'desktop'}/${step}`;
    console.log('[create-forms] ' + phase);
  }

  function isWrite(response) {
    if (!/\/api\/platform\/(equipment|checklists)$/.test(response.url())) return false;
    const operation = response.request().postDataJSON().operation;
    return operation === 'create' || operation === 'save';
  }

  async function dismissToasts() {
    for (const dismiss of await page.locator('button[aria-label="Dismiss"]').all()) {
      await dismiss.click();
      await dismiss.waitFor({ state: 'hidden' });
    }
  }

  async function fillDraft(form, name, modal) {
    await modal.getByRole('textbox', { name: form.nameField, exact: true }).fill(name);
    for (const [field, value] of form.fields) await modal.getByRole('textbox', { name: field, exact: true }).fill(value);
  }

  async function assertDraft(form, name, modal) {
    if (await modal.getByRole('textbox', { name: form.nameField, exact: true }).inputValue() !== name) throw new Error('Create lost the name draft');
    for (const [field, value] of form.fields) {
      if (await modal.getByRole('textbox', { name: field, exact: true }).inputValue() !== value) throw new Error('Create lost the ' + field + ' draft');
    }
  }

  async function openForm(form) {
    await page.getByRole('button', { name: form.opener, exact: true }).click();
    const modal = page.getByRole('dialog', { name: form.title, exact: true });
    await modal.getByRole('textbox', { name: form.nameField, exact: true }).waitFor();
    return modal;
  }

  async function finishAnimations(modal) {
    await modal.evaluate(element => Promise.all(element.getAnimations({ subtree: true }).map(animation => animation.finished.catch(() => undefined))));
  }

  async function exerciseForm(form, viewportWidth) {
    const phone = viewportWidth < 768;
    const viewLabel = phone ? `phone-${viewportWidth}` : 'desktop';
    checkpoint(form, phone, 'open-and-fill');
    await page.setViewportSize(phone ? { width: viewportWidth, height: 844 } : { width: 1440, height: 1000 });
    await page.goto(origin + form.path);
    await page.getByRole('heading', { name: form.heading, exact: true }).waitFor();
    let modal = await openForm(form);
    const draftName = form.name + (phone ? ' phone retry' : ' desktop retry');
    await fillDraft(form, draftName, modal);
    const startCount = writes.length;
    const failure = holdWrite('failure');
    checkpoint(form, phone, 'pending-duplicate-guard');
    await modal.getByRole('button', { name: 'Create', exact: true }).click();
    await failure.started.promise;
    const pendingButton = modal.getByRole('button', { name: 'Creating…', exact: true });
    if (!(await pendingButton.isDisabled())) throw new Error('Pending create permits duplicate submission');
    await pendingButton.evaluate(button => button.click());
    if (writes.length !== startCount + 1) throw new Error('Duplicate create reached the API');
    await assertDraft(form, draftName, modal);
    failure.release.resolve();
    const alert = modal.getByRole('alert').filter({ hasText: form.errorTitle });
    const toastRegion = page.getByRole('region', { name: 'Notifications', exact: true });
    const notice = toastRegion.getByText(form.errorTitle, { exact: true });
    if (form.name === 'equipment') {
      await notice.waitFor();
      const card = toastRegion.getByRole('dialog').filter({ hasText: form.errorTitle }).first();
      await card.waitFor();
      if (await toastRegion.getAttribute('aria-live') !== 'polite' || await card.getAttribute('aria-hidden') === 'true') throw new Error('Equipment create error is not announced or accessible.');
      await page.keyboard.press('F6');
      const dismiss = card.getByRole('button', { name: 'Dismiss', exact: true });
      await dismiss.waitFor();
      await page.keyboard.press('Tab');
      await page.keyboard.press('Tab');
      if (!await dismiss.evaluate(element => element === document.activeElement)) throw new Error('Equipment create dismiss button is not reachable by keyboard.');
      await page.keyboard.press('Enter');
      await notice.waitFor({ state: 'hidden' });
      if (await alert.count()) throw new Error('Equipment create failure remained inline after dismissal.');
      const create = modal.getByRole('button', { name: 'Create', exact: true });
      const reachable = await create.evaluate(element => {
        const rect = element.getBoundingClientRect();
        const target = document.elementFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2);
        return Boolean(target && (target === element || element.contains(target)));
      });
      if (!reachable) throw new Error(`Create is not reachable at ${viewportWidth}px after dismissal.`);
    } else {
      await alert.waitFor();
    }
    checkpoint(form, phone, 'failure-retains-draft');
    await assertDraft(form, draftName, modal);
    if (form.name !== 'equipment' && await toastRegion.getByText(form.errorTitle, { exact: true }).count()) throw new Error('Create failure escaped into a toast');
    if (await modal.getByRole('button', { name: 'Create', exact: true }).isDisabled()) throw new Error('Failed create cannot retry');
    await finishAnimations(modal);
    if (await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth)) throw new Error('Create form overflows the viewport');
    await page.screenshot({ path: 'output/playwright/' + form.name + '-' + viewLabel + '-create-failure.png' });

    const success = holdWrite('success');
    checkpoint(form, phone, 'retry-success');
    await modal.getByRole('button', { name: 'Create', exact: true }).click();
    await success.started.promise;
    await assertDraft(form, draftName, modal);
    if (await alert.count()) throw new Error('Retry did not clear its old inline error');
    success.release.resolve();
    await modal.waitFor({ state: 'hidden' });
    await page.getByText(draftName, { exact: true }).first().waitFor();
    if (writes.length !== startCount + 2) throw new Error('Retry did not make exactly one additional create');
    const input = writes.at(-1).input;
    if ((input.equipment ?? input.checklist).name !== draftName) throw new Error('Retry submitted the wrong draft');
    const firstDraft = writes[startCount].input;
    if ((firstDraft.equipment ?? firstDraft.checklist).id !== (input.equipment ?? input.checklist).id) throw new Error('Retry changed its attempt identity');
    await dismissToasts();

    modal = await openForm(form);
    if (await modal.getByRole('textbox', { name: form.nameField, exact: true }).inputValue() !== '') throw new Error('Successful creation did not reset the next form');
    await fillDraft(form, 'Canceled ' + draftName, modal);
    const late = holdWrite('success');
    checkpoint(form, phone, 'cancel-and-reopen-pending');
    await modal.getByRole('button', { name: 'Create', exact: true }).click();
    await late.started.promise;
    await modal.getByRole('button', { name: 'Cancel', exact: true }).click();
    await modal.waitFor({ state: 'hidden' });
    modal = await openForm(form);
    if (await modal.getByRole('textbox', { name: form.nameField, exact: true }).inputValue() !== '') throw new Error('Cancel retained an unwanted draft');
    const newName = 'Newer ' + draftName;
    await fillDraft(form, newName, modal);
    const lateResponse = page.waitForResponse(isWrite);
    late.release.resolve();
    await lateResponse;
    await page.getByText('Canceled ' + draftName, { exact: true }).first().waitFor({ state: 'attached' });
    await assertDraft(form, newName, modal);
    if (!(await modal.isVisible()) || await modal.getByRole('button', { name: 'Create', exact: true }).isDisabled()) throw new Error('Late completion changed the reopened form');
    if (await modal.getByRole('alert').count()) throw new Error('Late completion reported against a newer form');
    await finishAnimations(modal);
    await page.screenshot({ path: 'output/playwright/' + form.name + '-' + viewLabel + '-create-reopen.png' });
    await modal.getByRole('button', { name: 'Cancel', exact: true }).click();
    await modal.waitFor({ state: 'hidden' });
    await dismissToasts();
    completed.push(`${form.name}/${viewLabel}/normal-lifecycle`);
    checkpoint(form, phone, 'normal-lifecycle-passed');
  }

  async function exerciseAmbiguousCreate(form, viewportWidth) {
    const phone = viewportWidth < 768;
    const viewLabel = phone ? `phone-${viewportWidth}` : 'desktop';
    checkpoint(form, phone, 'lost-response-readback');
    await page.setViewportSize(phone ? { width: viewportWidth, height: 844 } : { width: 1440, height: 1000 });
    await page.goto(origin + form.path);
    await page.getByRole('heading', { name: form.heading, exact: true }).waitFor();
    let modal = await openForm(form);
    const suffix = form.name + (phone ? ' phone' : ' desktop');
    const recoveredName = 'Recovered ' + suffix;
    await fillDraft(form, recoveredName, modal);
    let pending = holdWrite('lost');
    const startCount = writes.length;
    await modal.getByRole('button', { name: 'Create', exact: true }).click();
    await pending.started.promise;
    pending.release.resolve();
    await modal.waitFor({ state: 'hidden' });
    await page.getByText(recoveredName, { exact: true }).first().waitFor();
    if (writes.length !== startCount + 1) throw new Error('Confirmed readback required an unnecessary second create');
    await dismissToasts();

    modal = await openForm(form);
    const originalName = 'Earlier ' + suffix;
    const editedName = 'Edited ' + suffix;
    await fillDraft(form, originalName, modal);
    pending = holdWrite('lost-unreadable');
    checkpoint(form, phone, 'lost-response-and-readback-retains-draft');
    await modal.getByRole('button', { name: 'Create', exact: true }).click();
    await pending.started.promise;
    pending.release.resolve();
    await modal.getByRole('alert').filter({ hasText: form.errorTitle }).waitFor();
    const originalWrite = writes.at(-1).input;
    const originalId = (originalWrite.equipment ?? originalWrite.checklist).id;
    await fillDraft(form, editedName, modal);
    checkpoint(form, phone, 'edited-retry-canonical-review');
    await modal.getByRole('button', { name: 'Create', exact: true }).click();
    const review = modal.getByRole('alert').filter({ hasText: 'Already created with different details' });
    await review.waitFor();
    await assertDraft(form, editedName, modal);
    const retryWrite = writes.at(-1).input;
    if ((retryWrite.equipment ?? retryWrite.checklist).id !== originalId) throw new Error('Ambiguous retry generated a new identity');
    if (form.records.filter(item => item.id === originalId).length !== 1 || form.records.find(item => item.id === originalId).name !== originalName) throw new Error('Ambiguous retry duplicated or overwrote the canonical record');
    const reviewLink = review.getByRole('link', { name: 'Review saved item', exact: true });
    if (!(await reviewLink.getAttribute('href')).endsWith('/' + originalId)) throw new Error('Review does not point at the saved record');
    await finishAnimations(modal);
    await page.screenshot({ path: 'output/playwright/' + form.name + '-' + viewLabel + '-create-ambiguous-review.png' });
    const reviewEvent = page.waitForEvent('popup');
    checkpoint(form, phone, 'review-opens-canonical-record');
    await reviewLink.click();
    const reviewPage = await reviewEvent;
    await reviewPage.getByText(originalName, { exact: true }).first().waitFor();
    await reviewPage.close();
    await assertDraft(form, editedName, modal);
    await modal.getByRole('button', { name: 'Cancel', exact: true }).click();
    await modal.waitFor({ state: 'hidden' });

    modal = await openForm(form);
    const removedName = 'Removed ' + suffix;
    await fillDraft(form, removedName, modal);
    pending = holdWrite('lost-unreadable');
    checkpoint(form, phone, 'removed-record-replay');
    await modal.getByRole('button', { name: 'Create', exact: true }).click();
    await pending.started.promise;
    pending.release.resolve();
    await modal.getByRole('alert').filter({ hasText: form.errorTitle }).waitFor();
    const removedWrite = writes.at(-1).input;
    const removedId = (removedWrite.equipment ?? removedWrite.checklist).id;
    form.records.splice(form.records.findIndex(item => item.id === removedId), 1);
    await modal.getByRole('button', { name: 'Create', exact: true }).click();
    await modal.getByRole('alert').getByText(/has since been removed/).waitFor();
    await assertDraft(form, removedName, modal);
    if (form.records.some(item => item.id === removedId)) throw new Error('A replay resurrected deleted equipment');
    await modal.getByRole('button', { name: 'Cancel', exact: true }).click();
    await modal.waitFor({ state: 'hidden' });
    completed.push(`${form.name}/${viewLabel}/ambiguous-lifecycle`);
    checkpoint(form, phone, 'ambiguous-lifecycle-passed');
  }

  const forms = [
    { name: 'equipment', title: 'New equipment', path: '/equipment', heading: 'Equipment', opener: 'Add equipment', nameField: 'Equipment name', fields: [['Serial number', 'CAM-NEW-001'], ['Equipment location', 'Store room']], errorTitle: "Couldn't add equipment", records: equipment },
    { name: 'checklist-template', title: 'New checklist', path: '/checklists/templates', heading: 'Checklist templates', opener: 'New template', nameField: 'Checklist name', fields: [['Checklist description', 'Prepare the production equipment']], errorTitle: "Couldn't create checklist template", records: checklists },
  ];
  try {
    for (const form of forms) {
      for (const width of form.name === 'equipment' ? [1440, 390, 320] : [1440, 390]) await exerciseForm(form, width);
      await exerciseAmbiguousCreate(form, 1440);
      await exerciseAmbiguousCreate(form, 390);
    }
    if (missing.size) throw new Error('Missing fixture operations: ' + [...missing].join(', '));
    if (errors.length) throw new Error('Browser errors: ' + errors.join('; '));
    console.log('[create-forms] COMPLETE ' + completed.length + ' cases');
    return { passed: completed };
  } catch (error) {
    const state = await page.evaluate(() => ({
      url: location.href,
      dialogs: [...document.querySelectorAll('[role="dialog"]')].map(element => ({ label: element.getAttribute('aria-label'), text: element.textContent })),
      fields: [...document.querySelectorAll('input')].map(input => ({ name: input.name, label: input.getAttribute('aria-label'), value: input.value, disabled: input.disabled })),
      alerts: [...document.querySelectorAll('[role="alert"]')].map(element => element.textContent),
    })).catch(() => ({ url: page.url(), unavailable: true }));
    await page.screenshot({ path: 'output/playwright/create-forms-failure.png' }).catch(() => undefined);
    throw new Error(`[create-forms ${phase}] ${error instanceof Error ? error.message : String(error)}\nUI: ${JSON.stringify(state)}`);
  } finally {
    await page.context().unroute('**/api/**');
  }
}
