// Run after console-quality.browser-test.js using the isolated browser runner.
// Every API call is intercepted; no hosted auth session or data is touched.
async (page) => {
  const origin = new URL(page.url()).origin;
  if (!/^http:\/\/127\.0\.0\.1:\d+$/.test(origin)) throw new Error('Use an isolated loopback preview.');
  const user = { id: 'signout-user', email: 'signout@example.test', name: 'Craig', surname: 'Reviewer', emailVerified: true, image: null };
  const role = { id: 'signout-admin', name: 'Admin', can_create: true, can_read: true, can_update: true, can_delete: true, can_manage_roles: true };
  const missing = new Set();
  const pageErrors = [];
  let signedIn = true;
  let hasWorkspace = true;
  let failSignOut = true;
  let loseSignOutReply = false;
  let verificationUnavailable = false;
  let sessionChecks = 0;
  let signOutAttempts = 0;
  let holdSignOut = false;
  let releaseSignOut;
  let waitForPushUnsubscribe;
  let holdPushUnsubscribe;
  let releasePushUnsubscribe;
  let pushUnsubscribeAttempts = 0;
  page.removeAllListeners('pageerror');
  page.on('pageerror', error => pageErrors.push(error.message));
  await page.unroute('**/api/**');
  const empty = new Set(['requests.list', 'requests.listArchived', 'requests.listAssignedIds', 'requests.listAssignees', 'equipment.list', 'bookings.list', 'checklists.list', 'venues.list', 'venues.listEvents', 'venueBookings.list', 'streams.list', 'streams.listZoomMeetings', 'overview.scheduledMessages', 'users.all', 'users.requestAssignees', 'users.withRoles', 'users.invitations', 'users.memberTypes', 'broadcasts.list', 'telegram.listGroups']);
  await page.route('**/api/**', async route => {
    const path = new URL(route.request().url()).pathname;
    if (path === '/api/auth/get-session') {
      sessionChecks += 1;
      if (verificationUnavailable) return route.fulfill({ status: 503, json: { error: { code: 'auth_unavailable', message: 'Temporarily unavailable' } } });
      return route.fulfill({ json: signedIn ? { session: { id: 'signout-session', userId: user.id, expiresAt: '2099-01-01T00:00:00Z' }, user } : null });
    }
    if (path === '/api/auth/sign-out') {
      signOutAttempts += 1;
      if (waitForPushUnsubscribe) await waitForPushUnsubscribe;
      if (holdSignOut) await new Promise(resolve => { releaseSignOut = resolve; });
      if (failSignOut) return route.fulfill({ status: 503, json: { error: { code: 'unavailable', message: 'Temporarily unavailable' } } });
      signedIn = false;
      if (loseSignOutReply) return route.abort('connectionreset');
      return route.fulfill({ json: { success: true } });
    }
    if (!path.startsWith('/api/platform/')) { missing.add(path); return route.fulfill({ status: 404, json: { error: { code: 'fixture_missing', message: path } } }); }
    const { operation } = route.request().postDataJSON();
    const key = `${path.split('/').pop()}.${operation}`;
    let json;
    if (key === 'push.unsubscribe') {
      pushUnsubscribeAttempts += 1;
      holdPushUnsubscribe?.();
      await new Promise(resolve => { releasePushUnsubscribe = resolve; });
      json = null;
    }
    else if (key === 'users.getProfile') json = { ...user, avatarUrl: null, telegramChatId: null, currentDuty: null, statusMessage: null };
    else if (key === 'users.getPreferences') json = { defaultCalendarView: 'week', overviewItemKinds: ['request', 'equipment', 'venue', 'stream', 'message'] };
    else if (key === 'workspaces.directory') json = hasWorkspace ? { workspaces: [{ id: 'signout-workspace', name: 'Media team', slug: 'media-team', description: null }], memberships: [{ workspaceId: 'signout-workspace', userId: user.id, role }] } : { workspaces: [], memberships: [] };
    else if (key === 'requests.listCategories') json = [];
    else if (key === 'users.checklistAssignees') json = {};
    else if (key === 'users.availableRoles') json = [role];
    else if (key === 'notification-settings.get') json = { workspaceId: 'signout-workspace', timezone: 'Africa/Johannesburg', dateFormat: 'day-month-year-time', autoArchiveCompletedRequestsDays: 7, autoArchiveReturnedBookingsDays: 7 };
    else if (key === 'notification-settings.destinationReviews') json = { items: [], nextCursor: null };
    else if (empty.has(key)) json = [];
    else { missing.add(key); return route.fulfill({ status: 500, json: { error: { code: 'fixture_missing', message: key } } }); }
    return route.fulfill({ json });
  });

  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto(`${origin}/equipment`);
  await page.getByRole('heading', { name: 'Equipment', exact: true }).waitFor();
  const account = page.getByRole('button', { name: /Account menu for/ });
  const initialSessionChecks = sessionChecks;
  await account.click();
  await page.getByRole('menuitem', { name: 'Log out', exact: true }).click();
  await page.getByRole('region', { name: 'Notifications' }).getByText("Couldn't log out", { exact: true }).waitFor();
  await page.getByRole('region', { name: 'Notifications' }).getByText("You're still signed in. Please try again.", { exact: true }).waitFor();
  if (page.url() !== `${origin}/equipment` || !signedIn || signOutAttempts !== 1) throw new Error('Failed logout changed the established session or route');
  if (sessionChecks !== initialSessionChecks + 1) throw new Error('Logout failure was shown without confirming the session remained active');
  await page.getByRole('heading', { name: 'Equipment', exact: true }).waitFor();
  await page.screenshot({ path: 'output/playwright/signout-failed-retryable-desktop.png', animations: 'disabled' });

  // Retry through the normal account menu using the keyboard.
  if (!(await account.evaluate(element => element === document.activeElement))) throw new Error('Account menu did not restore focus after the failed logout');
  await page.keyboard.press('ArrowUp');
  const retry = page.getByRole('menuitem', { name: 'Log out', exact: true });
  await retry.waitFor();
  if (await retry.isDisabled()) throw new Error('Logout remained disabled after a failed request');
  await retry.and(page.locator(':focus')).waitFor();
  failSignOut = false;
  holdSignOut = true;
  await page.keyboard.press('Enter');
  await account.waitFor();
  // The request stays pending so the menu can expose its existing busy state.
  await account.click();
  const busy = page.getByRole('menuitem', { name: 'Logging out…', exact: true });
  await busy.waitFor();
  if (!(await busy.isDisabled())) throw new Error('Pending logout is not disabled');
  if (!releaseSignOut) throw new Error('Logout retry did not reach the fixture');
  releaseSignOut();
  await page.waitForURL(`${origin}/login`);
  await page.getByRole('button', { name: 'Continue with Google', exact: true }).waitFor();
  if (signedIn || signOutAttempts !== 2) throw new Error('Retry did not revoke the session exactly once');

  // A fresh phone session can also complete ordinary pointer-driven logout.
  signedIn = true;
  holdSignOut = false;
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`${origin}/equipment`);
  await page.getByRole('heading', { name: 'Equipment', exact: true }).waitFor();
  await account.click();
  const phoneAccountDialog = page.getByRole('dialog', { name: 'Workspace and account', exact: true });
  await phoneAccountDialog.getByRole('button', { name: 'Log out', exact: true }).click();
  await page.waitForURL(`${origin}/login`);
  await page.getByRole('button', { name: 'Continue with Google', exact: true }).waitFor();
  await page.screenshot({ path: 'output/playwright/signout-success-phone.png', animations: 'disabled' });
  if (signedIn || signOutAttempts !== 3) throw new Error('Phone logout did not revoke the session');

  signedIn = true;
  hasWorkspace = false;
  failSignOut = true;
  await page.goto(`${origin}/equipment`);
  await page.getByText('No workspace access', { exact: true }).waitFor();
  const signOut = page.getByRole('button', { name: 'Sign out', exact: true });
  await signOut.click();
  await page.getByRole('region', { name: 'Notifications' }).getByText("Couldn't log out", { exact: true }).waitFor();
  if (page.url() !== `${origin}/equipment` || !signedIn || signOutAttempts !== 4 || await signOut.isDisabled()) throw new Error('No-workspace logout failure is not retryable');
  await page.screenshot({ path: 'output/playwright/signout-no-workspace-failure-phone.png', animations: 'disabled' });
  failSignOut = false;
  holdSignOut = true;
  await signOut.focus();
  await page.keyboard.press('Enter');
  const busySignOut = page.getByRole('button', { name: 'Signing out…', exact: true });
  await busySignOut.waitFor();
  if (!(await busySignOut.isDisabled()) || await busySignOut.getAttribute('aria-busy') !== 'true') throw new Error('No-workspace pending logout is not disabled and busy');
  releaseSignOut();
  await page.waitForURL(`${origin}/login`);
  await page.getByRole('button', { name: 'Continue with Google', exact: true }).waitFor();
  if (signedIn || signOutAttempts !== 5) throw new Error('No-workspace keyboard retry did not revoke the session');

  // Expose a device subscription and hold its server deletion independently.
  signedIn = true;
  hasWorkspace = true;
  holdSignOut = false;
  await page.addInitScript(userId => {
    if (localStorage.getItem('auth-signout-push-test') !== 'enabled') return;
    let subscription = {
      endpoint: 'https://push.example.test/session-revocation',
      unsubscribe: async () => {
        subscription = null;
        return true;
      },
    };
    const registration = { pushManager: { getSubscription: async () => subscription }, getNotifications: async () => [] };
    Object.defineProperty(navigator.serviceWorker, 'getRegistration', { configurable: true, value: async () => registration });
    localStorage.setItem('moc-console-push-owner', userId);
  }, user.id);
  await page.evaluate(() => localStorage.setItem('auth-signout-push-test', 'enabled'));
  waitForPushUnsubscribe = new Promise(resolve => { holdPushUnsubscribe = resolve; });
  await page.setViewportSize({ width: 1440, height: 1000 });
  try {
    await page.goto(`${origin}/equipment`);
    await page.getByRole('heading', { name: 'Equipment', exact: true }).waitFor();
    await account.click();
    await page.getByRole('menuitem', { name: 'Log out', exact: true }).click();
    await page.waitForURL(`${origin}/login`, { timeout: 10000 });
    await page.getByRole('button', { name: 'Continue with Google', exact: true }).waitFor();
    if (signedIn || signOutAttempts !== 6 || pushUnsubscribeAttempts !== 1 || !releasePushUnsubscribe) throw new Error('Optional push cleanup held the authoritative logout open');
  } finally {
    releasePushUnsubscribe?.();
    await page.evaluate(() => localStorage.removeItem('auth-signout-push-test'));
  }

  waitForPushUnsubscribe = undefined;
  signedIn = true;
  loseSignOutReply = true;
  await page.goto(`${origin}/equipment`);
  await page.getByRole('heading', { name: 'Equipment', exact: true }).waitFor();
  const beforeLostReply = sessionChecks;
  await account.click();
  await page.getByRole('menuitem', { name: 'Log out', exact: true }).click();
  await page.waitForURL(`${origin}/login`);
  await page.getByRole('button', { name: 'Continue with Google', exact: true }).waitFor();
  if (signedIn || signOutAttempts !== 7 || sessionChecks <= beforeLostReply) throw new Error('The browser did not confirm revocation after the logout reply was lost');

  signedIn = true;
  await page.goto(`${origin}/equipment`);
  const equipment = page.getByRole('heading', { name: 'Equipment', exact: true });
  await equipment.waitFor();
  verificationUnavailable = true;
  await account.click();
  await page.getByRole('menuitem', { name: 'Log out', exact: true }).click();
  const notifications = page.getByRole('region', { name: 'Notifications' });
  await notifications.getByText("Couldn't check your sign-in status", { exact: true }).waitFor();
  if (!await equipment.isVisible() || page.url() !== `${origin}/equipment`) throw new Error('Unavailable verification discarded the established workspace');
  if (await page.getByText("You're still signed in. Please try again.", { exact: true }).count()) throw new Error('Unavailable verification incorrectly declared the session active');
  verificationUnavailable = false;
  await notifications.getByText('Retry', { exact: true }).click();
  await page.waitForURL(url => url.pathname === '/login');
  await page.getByRole('button', { name: 'Continue with Google', exact: true }).waitFor();
  if (signedIn || signOutAttempts !== 8) throw new Error('Checking the session again did not recover the revoked session');

  if (pageErrors.length) throw new Error(`Browser exceptions: ${pageErrors.join('; ')}`);
  if (missing.size) throw new Error(`Missing fixtures: ${[...missing].join(', ')}`);
  return { passed: ['pointer logout failure confirms active session and retains route and account', 'visible retryable logout error', 'keyboard retry and busy state', 'successful revocation reaches login', 'phone pointer logout', 'no-workspace logout failure, keyboard retry and busy state', 'authoritative sign-out completes with push unsubscribe held', 'lost reply immediately reconciles revoked authority', 'unavailable verification retains workspace and offers retry without asserting an active session'], missing: [...missing] };
}
