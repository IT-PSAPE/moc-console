// Isolated UI regression. Real existing-session admission is covered by the
// local PostgreSQL auth-flow integration; every browser API call is intercepted.
async (page) => {
  const origin = new URL(page.url()).origin;
  if (!/^http:\/\/127\.0\.0\.1:\d+$/.test(origin)) throw new Error('Use an isolated loopback preview.');
  const user = { id: 'auth-admission-user', email: 'auth-admission@example.test', name: 'Existing', surname: 'Member', emailVerified: true, image: null };
  const viewer = { id: 'viewer', name: 'Viewer', can_create: false, can_read: true, can_update: false, can_delete: false, can_manage_roles: false };
  const initialProfile = { ...user, name: 'Old profile', avatarUrl: null, telegramChatId: '123456', currentDuty: null, statusMessage: null };
  const workspaceA = { id: 'auth-workspace-a', name: 'Existing workspace', slug: 'existing', description: null };
  const workspaceB = { id: 'auth-workspace-b', name: 'Invited workspace', slug: 'invited', description: null };
  const linkedRequest = { id: '6ede5bc4-7224-4c92-b970-1504d568ac52', title: 'Shared workspace request', status: 'not_started', category: 'video', categoryName: 'Video', createdAt: '2026-11-18T00:00:00Z', updatedAt: '2026-11-18T00:00:00Z', dueDate: '2026-11-20T00:00:00Z', requestedBy: 'Media team', who: '', what: '', when: '', where: '', why: '', how: '' };
  const missing = new Set();
  const pageErrors = [];
  const requestScopes = [];
  const socialSignIns = [];
  let legacyResolutions = 0;
  let signedIn = true;
  let profile;
  let holdNextProfile = false;
  let heldProfileRequest;
  let releaseProfile;
  let invitationAccepted = false;
  let acceptOnSessionRead = false;
  function recordError(error) { pageErrors.push(error.message); }
  page.on('pageerror', recordError);
  const empty = new Set(['requests.list', 'requests.listArchived', 'requests.listAssignedIds', 'requests.listAssignees', 'equipment.list', 'bookings.list', 'checklists.list', 'venues.list', 'venues.listEvents', 'venueBookings.list', 'streams.list', 'streams.listZoomMeetings', 'overview.scheduledMessages', 'users.all', 'users.requestAssignees', 'users.withRoles', 'users.invitations', 'users.memberTypes', 'broadcasts.list', 'telegram.listGroups', 'requests.listCategories']);
  await page.unroute('**/api/**');
  await page.route('**/api/**', async route => {
    const path = new URL(route.request().url()).pathname;
    if (path === '/api/auth/get-session') {
      if (acceptOnSessionRead) invitationAccepted = true;
      return route.fulfill({ json: signedIn ? { session: { id: 'existing-auth-session', userId: user.id, expiresAt: '2099-01-01T00:00:00Z' }, user } : null });
    }
    if (path === '/api/auth/sign-in/social') {
      socialSignIns.push(route.request().postDataJSON());
      return route.fulfill({ json: { url: `${origin}/auth-test-consent` } });
    }
    if (!path.startsWith('/api/platform/')) { missing.add(path); return route.fulfill({ status: 404, json: { error: { code: 'fixture_missing', message: path } } }); }
    const { operation, input } = route.request().postDataJSON();
    const key = `${path.split('/').pop()}.${operation}`;
    let json;
    if (key === 'users.getProfile') {
      json = profile;
      if (holdNextProfile) {
        holdNextProfile = false;
        heldProfileRequest = route.request();
        await new Promise(resolve => { releaseProfile = resolve; });
      }
    }
    else if (key === 'users.updateProfile') { profile = { ...profile, ...input }; json = null; }
    else if (key === 'users.getPreferences') json = { defaultCalendarView: 'week', overviewItemKinds: ['request'] };
    else if (key === 'workspaces.directory') {
      const workspaces = invitationAccepted ? [workspaceA, workspaceB] : [workspaceA];
      json = { workspaces, memberships: workspaces.map(workspace => ({ workspaceId: workspace.id, userId: user.id, role: viewer })) };
    }
    else if (key === 'workspaces.resolveRecordWorkspace') {
      legacyResolutions += 1;
      if (input.kind !== 'request' || input.id !== linkedRequest.id || route.request().headers()['x-moc-workspace']) throw new Error('Legacy request did not use actor-only workspace lookup');
      json = workspaceA.id;
    }
    else if (key === 'requests.getById') {
      const workspaceId = route.request().headers()['x-moc-workspace'];
      requestScopes.push(workspaceId);
      json = workspaceId === workspaceA.id && input.id === linkedRequest.id ? linkedRequest : null;
    }
    else if (key === 'discussion.listComments' || key === 'discussion.listActivity') json = { items: [], nextCursor: null };
    else if (key === 'dailyQuotes.getDaily') json = { quote: null, date: '2026-11-18', timezone: 'Africa/Johannesburg', overridden: false };
    else if (key === 'push.config') json = { enabled: false, publicKey: null };
    else if (key === 'notification-settings.get') json = { workspaceId: workspaceA.id, timezone: 'Africa/Johannesburg', dateFormat: 'day-month-year-time', autoArchiveCompletedRequestsDays: 7, autoArchiveReturnedBookingsDays: 7 };
    else if (key === 'notification-settings.destinationReviews') json = { items: [], nextCursor: null };
    else if (key === 'users.checklistAssignees') json = {};
    else if (empty.has(key)) json = [];
    else { missing.add(key); return route.fulfill({ status: 500, json: { error: { code: 'fixture_missing', message: key } } }); }
    return route.fulfill({ json });
  });
  const account = page.getByRole('button', { name: /Account menu for/ });
  async function revealAccount() {
    await account.waitFor();
  }
  async function openAccount() {
    await revealAccount();
    await account.click();
  }
  async function selectAccountAction(name, phone) {
    if (phone) await page.getByRole('dialog', { name: 'Workspace and account', exact: true }).getByRole('button', { name, exact: true }).click();
    else await page.getByRole('menuitem', { name, exact: true }).click();
  }
  async function selectWorkspace(name, phone) {
    if (phone) await page.getByRole('dialog', { name: 'Workspace and account', exact: true }).getByRole('button', { name, exact: true }).click();
    else await page.getByRole('menuitem', { name, exact: true }).click();
  }
  try {
    for (const phone of [false, true]) {
      profile = initialProfile;
      invitationAccepted = false;
      acceptOnSessionRead = false;
      await page.setViewportSize(phone ? { width: 390, height: 844 } : { width: 1440, height: 1000 });
      await page.goto(`${origin}/equipment`);
      await page.getByRole('heading', { name: 'Equipment', exact: true }).waitFor();
      await openAccount();
      await selectAccountAction('Edit profile', phone);
      const editor = page.getByRole('dialog', { name: 'Edit profile', exact: true });
      await editor.getByRole('textbox', { name: 'First name', exact: true }).waitFor();
      holdNextProfile = true;
      const pending = page.waitForRequest(request => request.url().endsWith('/api/platform/users') && request.postDataJSON().operation === 'getProfile');
      await page.evaluate(() => window.dispatchEvent(new Event('focus')));
      await pending;
      const savedName = phone ? 'Saved phone profile' : 'Saved desktop profile';
      await editor.getByRole('textbox', { name: 'First name', exact: true }).fill(savedName);
      await editor.getByRole('button', { name: 'Save', exact: true }).click();
      await editor.waitFor({ state: 'hidden' });
      const released = page.waitForResponse(response => response.request() === heldProfileRequest);
      releaseProfile();
      await (await released).finished();
      await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
      if (phone) {
        const accountDialog = page.getByRole('dialog', { name: 'Workspace and account', exact: true });
        await accountDialog.getByText(`${savedName} ${user.surname}`, { exact: true }).waitFor();
        await selectAccountAction('Edit profile', phone);
      } else {
        await revealAccount();
        if (!(await account.getAttribute('aria-label')).includes(savedName)) throw new Error('A late profile read reverted the saved account name');
        await account.click();
        await selectAccountAction('Edit profile', phone);
      }
      if (await editor.getByRole('textbox', { name: 'First name', exact: true }).inputValue() !== savedName) throw new Error('Reopened profile restored the old read');
      await page.screenshot({ path: `output/playwright/auth-profile-order-${phone ? 'phone' : 'desktop'}.png`, animations: 'disabled' });
      await editor.getByRole('button', { name: 'Cancel', exact: true }).click();
      await editor.waitFor({ state: 'hidden' });

      // Follow the invitation email's /login URL with the existing session.
      acceptOnSessionRead = true;
      await page.goto(`${origin}/login`);
      await page.waitForURL(`${origin}/overview`);
      await openAccount();
      await selectWorkspace(workspaceB.name, phone);
      await page.getByRole('button', { name: `Account menu for ${savedName} ${user.surname}. Current workspace: ${workspaceB.name}`, exact: true }).waitFor({ state: 'attached' });
    }

    await page.setViewportSize({ width: 1440, height: 1000 });
    await page.route('**/auth-test-consent', route => route.fulfill({ body: 'Isolated OAuth consent fixture' }));
    const destination = `/requests/${linkedRequest.id}?workspace=${workspaceA.id}&error=route-filter#discussion`;
    const login = `/login?${new URLSearchParams({ returnTo: destination })}`;
    const continueWithGoogle = page.getByRole('button', { name: 'Continue with Google', exact: true });
    const requestHeading = page.getByRole('heading', { name: linkedRequest.title, exact: true });
    signedIn = false;
    await page.goto(`${origin}${destination}`);
    await page.waitForURL(`${origin}${login}`);
    await continueWithGoogle.click();
    await page.waitForURL(`${origin}/auth-test-consent`);
    const { callbackURL, errorCallbackURL } = socialSignIns.at(-1);
    if (callbackURL !== `${origin}${destination}` || errorCallbackURL !== `${origin}${login}`) throw new Error('OAuth did not carry the relative destination, query and fragment');

    await page.goto(`${errorCallbackURL}&error=access_denied`);
    await page.getByRole('region', { name: 'Notifications' }).getByText('access denied', { exact: true }).waitFor();
    await continueWithGoogle.click();
    await page.waitForURL(`${origin}/auth-test-consent`);
    if (socialSignIns.at(-1).callbackURL !== callbackURL) throw new Error('OAuth retry lost the destination');
    signedIn = true;
    await page.goto(callbackURL);
    await requestHeading.waitFor();
    if (page.url() !== callbackURL || requestScopes.join(',') !== workspaceA.id) throw new Error('The successful callback did not preserve the route or authorize workspace A before reading it');

    await page.evaluate(() => Object.defineProperty(navigator, 'share', { configurable: true, value: async ({ url }) => { window.__authAdmissionSharedUrl = url; } }));
    await page.getByRole('button', { name: 'Share request link', exact: true }).click();
    const shared = await page.evaluate(() => window.__authAdmissionSharedUrl);
    if (shared !== `${origin}/requests/${linkedRequest.id}?workspace=${workspaceA.id}`) throw new Error('Request sharing did not include its workspace');

    const useWorkspaceB = () => page.evaluate(workspace => localStorage.setItem('currentWorkspaceId', workspace), workspaceB.id);
    await useWorkspaceB();
    await page.goto(`${origin}${login}`);
    await page.waitForURL(callbackURL);
    await requestHeading.waitFor();

    await useWorkspaceB();
    await page.goto(`${origin}/requests/${linkedRequest.id}?filter=legacy#discussion`);
    await page.waitForURL(`${origin}/requests/${linkedRequest.id}?filter=legacy&workspace=${workspaceA.id}#discussion`);
    await requestHeading.waitFor();
    if (legacyResolutions !== 1 || requestScopes.slice(-2).join(',') !== `${workspaceB.id},${workspaceA.id}`) throw new Error('The legacy link did not recover from the other workspace');

    await useWorkspaceB();
    const requestReads = requestScopes.length;
    await page.goto(`${origin}/requests/${linkedRequest.id}?workspace=unknown-workspace`);
    await page.getByRole('heading', { name: 'Workspace unavailable', exact: true }).waitFor();
    if (requestScopes.length !== requestReads || legacyResolutions !== 1) throw new Error('An explicit unavailable workspace issued a record read');

    signedIn = false;
    await page.goto(`${origin}/login?${new URLSearchParams({ returnTo: '//example.invalid/escape' })}`);
    await continueWithGoogle.click();
    await page.waitForURL(`${origin}/auth-test-consent`);
    const rejected = socialSignIns.at(-1);
    if (rejected.callbackURL !== `${origin}/overview` || rejected.errorCallbackURL !== `${origin}/login`) throw new Error('OAuth accepted an external return destination');
    signedIn = true;
    await page.goto(`${origin}/login?${new URLSearchParams({ returnTo: 'https://example.invalid/escape' })}`);
    await page.waitForURL(`${origin}/overview`);
  } finally { page.off('pageerror', recordError); }
  if (missing.size || pageErrors.length) throw new Error(`Fixture failures: ${[...missing, ...pageErrors].join('; ')}`);
  return { passed: ['desktop and phone late profile reads cannot revert a saved name', 'reopened profile retains authoritative name', 'existing-session invitation login reaches overview and newly invited workspace', 'OAuth success, error retry and existing-session recovery preserve the authorized Request destination', 'native share includes the Request workspace', 'legacy links recover across readable workspaces while explicit unavailable scopes issue no record reads', 'external return destinations fall back to the Console overview'], missing: [...missing] };
}
