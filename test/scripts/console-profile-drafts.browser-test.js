// Run against the isolated production Console preview with Playwright CLI.
// Every API call is intercepted; no hosted account or storage is touched.
async (page) => {
  const origin = new URL(page.url()).origin;
  if (!/^http:\/\/127\.0\.0\.1:\d+$/.test(origin)) throw new Error('Use an isolated loopback preview.');
  const user = { id: 'profile-user', email: 'profile@example.test', name: 'Profile', surname: 'Reviewer', emailVerified: true, image: null };
  const role = { id: 'profile-reader', name: 'Reader', can_create: false, can_read: true, can_update: false, can_delete: false, can_manage_roles: false };
  const initialProfile = { ...user, avatarUrl: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=', telegramChatId: null, currentDuty: 'Camera', statusMessage: 'Ready' };
  let profile = initialProfile;
  let failProfileSave = false;
  let textSaveCount = 0;
  let phase = 'fixture setup';
  const missing = new Set();
  const pageErrors = [];
  const empty = new Set(['requests.list', 'requests.listArchived', 'requests.listAssignedIds', 'requests.listAssignees', 'checklists.list', 'bookings.list', 'equipment.list', 'venues.list', 'venues.listEvents', 'venueBookings.list', 'streams.list', 'streams.listZoomMeetings', 'streams.listProviderCreateAttempts', 'overview.scheduledMessages', 'users.all', 'users.requestAssignees', 'users.withRoles', 'users.invitations', 'users.memberTypes', 'broadcasts.list', 'telegram.listGroups']);
  function recordError(error) { pageErrors.push(error.message); }
  page.on('pageerror', recordError);
  await page.unroute('**/api/**');
  await page.route('**/api/**', async route => {
    const path = new URL(route.request().url()).pathname;
    if (path === '/api/auth/get-session') return route.fulfill({ json: { session: { id: 'profile-session', userId: user.id, expiresAt: '2099-01-01T00:00:00Z' }, user } });
    if (!path.startsWith('/api/platform/')) { missing.add(path); return route.fulfill({ status: 404, json: { error: { code: 'fixture_missing', message: path } } }); }
    const { operation, input } = route.request().postDataJSON();
    const key = `${path.split('/').pop()}.${operation}`;
    let json;
    if (key === 'users.getProfile') json = profile;
    else if (key === 'users.updateProfile') {
      if ('avatarUrl' in input) profile = { ...profile, ...input, surname: 'Remote surname', currentDuty: 'Remote duty' };
      else {
        textSaveCount += 1;
        if (failProfileSave) return route.fulfill({ status: 503, json: { error: { code: 'unavailable', message: 'Retry the profile change.' } } });
        profile = { ...profile, ...input };
      }
      json = null;
    }
    else if (key === 'users.getPreferences') json = { defaultCalendarView: 'week', overviewItemKinds: ['request'] };
    else if (key === 'workspaces.directory') json = { workspaces: [{ id: 'profile-workspace', name: 'Profile checks', slug: 'profile-checks', description: null }], memberships: [{ workspaceId: 'profile-workspace', userId: user.id, role }] };
    else if (key === 'push.config') json = { enabled: false, publicKey: null };
    else if (key === 'requests.listCategories') json = [];
    else if (key === 'notification-settings.get') json = { workspaceId: 'profile-workspace', timezone: 'Africa/Johannesburg', dateFormat: 'day-month-year-time', autoArchiveCompletedRequestsDays: 7, autoArchiveReturnedBookingsDays: 7 };
    else if (empty.has(key)) json = [];
    else { missing.add(key); return route.fulfill({ status: 500, json: { error: { code: 'fixture_missing', message: key } } }); }
    return route.fulfill({ json });
  });

  const editor = page.getByRole('dialog', { name: 'Edit profile', exact: true });
  const unsaved = page.getByRole('dialog').filter({ hasText: 'Unsaved changes' });
  async function openProfile(phone) {
    const accountDialog = page.getByRole('dialog', { name: 'Workspace and account', exact: true });
    if (!phone || !(await accountDialog.isVisible())) await page.getByRole('button', { name: /Account menu for/ }).click();
    if (phone) await accountDialog.getByRole('button', { name: 'Edit profile', exact: true }).click();
    else await page.getByRole('menuitem', { name: 'Edit profile', exact: true }).click();
    await editor.waitFor();
  }
  async function expectFields(expected) {
    for (const [id, value] of Object.entries(expected)) {
      try {
        await page.waitForFunction(({ id, value }) => document.getElementById(id)?.value === value, { id, value });
      } catch (error) {
        const actual = await editor.locator('input, textarea').evaluateAll(fields => fields.map(field => ({ id: field.id, label: field.getAttribute('aria-label'), value: field.value })));
        throw new Error(`Profile ${phase}: expected ${id}=${JSON.stringify(value)}; observed ${JSON.stringify(actual)}; ${error.message}`);
      }
    }
  }
  try {
    for (const phone of [false, true]) {
      phase = `${phone ? 'phone' : 'desktop'} initial fields`;
      profile = initialProfile;
      textSaveCount = 0;
      await page.setViewportSize(phone ? { width: 390, height: 844 } : { width: 1440, height: 1000 });
      await page.goto(`${origin}/equipment`);
      await page.getByRole('heading', { name: 'Equipment', exact: true }).waitFor();
      await openProfile(phone);
      await expectFields({ 'given-name': 'Profile', 'family-name': 'Reviewer', duty: 'Camera', status: 'Ready' });
      await editor.getByRole('textbox', { name: 'First name', exact: true }).fill('Unsaved first name');
      await editor.getByRole('textbox', { name: 'Status', exact: true }).fill('Unsaved status');
      phase = `${phone ? 'phone' : 'desktop'} photo removal`;
      await editor.getByRole('button', { name: 'Remove photo', exact: true }).click();
      const removal = page.getByRole('alertdialog', { name: 'Remove profile photo?', exact: true });
      await removal.getByRole('button', { name: 'Remove photo', exact: true }).click();
      await removal.waitFor({ state: 'hidden' });
      await expectFields({ 'given-name': 'Unsaved first name', 'family-name': 'Remote surname', duty: 'Remote duty', status: 'Unsaved status' });
      // The unlinked Telegram row also refreshes the profile when the tab regains visibility.
      profile = { ...profile, currentDuty: 'Visible-tab duty', statusMessage: 'Remote status' };
      phase = `${phone ? 'phone' : 'desktop'} visibility refresh`;
      const refreshed = page.waitForResponse(response => response.url().endsWith('/api/platform/users') && response.request().postDataJSON().operation === 'getProfile');
      await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
      await refreshed;
      await expectFields({ 'given-name': 'Unsaved first name', 'family-name': 'Remote surname', duty: 'Visible-tab duty', status: 'Unsaved status' });
      phase = `${phone ? 'phone' : 'desktop'} unsaved guard cancel`;
      await editor.getByRole('button', { name: 'Cancel', exact: true }).click();
      await unsaved.waitFor();
      await unsaved.getByRole('button', { name: 'Cancel', exact: true }).click();
      await unsaved.waitFor({ state: 'hidden' });
      await expectFields({ 'given-name': 'Unsaved first name', status: 'Unsaved status' });

      phase = `${phone ? 'phone' : 'desktop'} failed save`;
      failProfileSave = true;
      await editor.getByRole('button', { name: 'Save', exact: true }).click();
      const notices = page.getByRole('region', { name: 'Notifications', exact: true });
      const failureNotice = notices.getByRole('dialog').filter({ hasText: "Couldn't update profile" });
      await failureNotice.waitFor();
      if (await notices.getAttribute('aria-live') !== 'polite' || await editor.getByRole('alert').filter({ hasText: "Couldn't update profile" }).count()) throw new Error('Profile save failure is not a floating announcement.');
      const dismiss = failureNotice.getByRole('button', { name: 'Dismiss', exact: true });
      await page.keyboard.press('F6');
      let dismissalFocused = false;
      for (let tabCount = 0; tabCount < 12 && !dismissalFocused; tabCount += 1) {
        await page.keyboard.press('Tab');
        dismissalFocused = await dismiss.evaluate(element => element === document.activeElement);
      }
      if (!dismissalFocused) throw new Error('Profile error dismissal is not reachable by keyboard.');
      await page.keyboard.press('Enter');
      await failureNotice.waitFor({ state: 'detached' });
      if (await notices.getByRole('dialog').filter({ hasText: "Couldn't update profile" }).count()) throw new Error('Profile error notice remained after dismissal.');
      await expectFields({ 'given-name': 'Unsaved first name', 'family-name': 'Remote surname', duty: 'Visible-tab duty', status: 'Unsaved status' });
      await page.screenshot({ path: `output/playwright/profile-inline-failure-${phone ? 'phone' : 'desktop'}.png` });
      phase = `${phone ? 'phone' : 'desktop'} successful retry`;
      failProfileSave = false;
      await editor.getByRole('button', { name: 'Save', exact: true }).click();
      await editor.waitFor({ state: 'hidden' });
      if (textSaveCount !== 2 || profile.name !== 'Unsaved first name' || profile.surname !== 'Remote surname' || profile.currentDuty !== 'Visible-tab duty' || profile.statusMessage !== 'Unsaved status') throw new Error('Profile retry did not save local and authoritative fields together.');

      await openProfile(phone);
      phase = `${phone ? 'phone' : 'desktop'} reopen saved fields`;
      await expectFields({ 'given-name': 'Unsaved first name', status: 'Unsaved status' });
      await editor.getByRole('textbox', { name: 'First name', exact: true }).fill('Discard this draft');
      await editor.getByRole('button', { name: 'Cancel', exact: true }).click();
      phase = `${phone ? 'phone' : 'desktop'} unsaved guard failed save`;
      failProfileSave = true;
      await unsaved.getByRole('button', { name: 'Save changes', exact: true }).click();
      await unsaved.getByRole('alert').getByText("Couldn't update profile", { exact: true }).waitFor();
      failProfileSave = false;
      await unsaved.getByRole('button', { name: 'Discard', exact: true }).click();
      await editor.waitFor({ state: 'hidden' });
      await openProfile(phone);
      phase = `${phone ? 'phone' : 'desktop'} reopen discarded fields`;
      await expectFields({ 'given-name': 'Unsaved first name', 'family-name': 'Remote surname', duty: 'Visible-tab duty', status: 'Unsaved status' });
      if (!(await editor.getByRole('button', { name: 'Save', exact: true }).isDisabled())) throw new Error('Reopened profile retained obsolete dirty state.');
      if (await editor.getByRole('alert').count()) throw new Error('Reopened profile retained an obsolete save error.');
      await page.screenshot({ path: `output/playwright/profile-drafts-${phone ? 'phone' : 'desktop'}.png` });
      await editor.getByRole('button', { name: 'Cancel', exact: true }).click();
      await editor.waitFor({ state: 'hidden' });
      const noticeLabels = await page.getByRole('region', { name: 'Notifications', exact: true }).getByRole('dialog').evaluateAll(cards => cards.map(card => card.getAttribute('aria-labelledby')).filter(Boolean));
      for (const label of noticeLabels) {
        const notice = page.getByRole('region', { name: 'Notifications', exact: true }).locator(`[role="dialog"][aria-labelledby="${label}"]`);
        if (!(await notice.count())) continue;
        // A success notice leaves on its own after four seconds, perhaps under the pointer.
        const gone = notice.waitFor({ state: 'detached' });
        await Promise.race([gone, notice.getByRole('button', { name: 'Dismiss', exact: true }).click()]);
        await gone;
      }
    }
  } catch (error) {
    throw new Error(`Profile ${phase}: ${error.message}`);
  } finally {
    page.off('pageerror', recordError);
  }
  if (pageErrors.length) throw new Error(`Browser exceptions: ${pageErrors.join('; ')}`);
  if (missing.size) throw new Error(`Missing fixtures: ${[...missing].join(', ')}`);
  return { passed: ['desktop and phone profile removal preserves text drafts', 'untouched remote fields stay current', 'Telegram visibility refresh preserves drafts', 'unsaved guard, failed save and successful retry', 'discard and reopen reset the editor'], missing: [...missing] };
}
