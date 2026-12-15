// Exercises the built Console with isolated API fixtures only.
async (page) => {
  const origin = new URL(page.url()).origin;
  if (!/^http:\/\/127\.0\.0\.1:\d+$/.test(origin)) throw new Error('Use an isolated loopback preview.');
  const user = { id: 'authority-user', email: 'user@example.test', name: 'Workspace', surname: 'Member', emailVerified: true, image: null };
  const editor = { id: 'editor', name: 'Editor', can_create: true, can_read: true, can_update: true, can_delete: true, can_manage_roles: false };
  const viewer = { ...editor, id: 'viewer', name: 'Viewer', can_create: false, can_update: false, can_delete: false };
  const source = { id: 'authority-source', name: 'Source team', slug: 'source-team', description: null };
  const other = { id: 'authority-other', name: 'Remaining team', slug: 'remaining-team', description: null };
  const record = {
    id: '6ede5bc4-7224-4c92-b970-1504d568ac52', title: 'Source workspace request', status: 'not_started', category: 'video', categoryName: 'Video',
    createdAt: '2026-11-18T00:00:00Z', updatedAt: '2026-11-18T00:00:00.123456Z', dueDate: '2099-11-20T00:00:00Z',
    requestedBy: 'Production team', who: 'Source workspace requester', what: 'Source workspace description', when: '', where: '', why: '', how: '',
  };
  const emptyOperations = new Set([
    'requests.listArchived', 'requests.listAssignedIds', 'requests.listAssignees', 'equipment.list', 'bookings.list', 'checklists.list', 'venues.list',
    'venues.listEvents', 'venueBookings.list', 'streams.list', 'streams.listZoomMeetings', 'streams.listProviderCreateAttempts', 'overview.scheduledMessages',
    'users.all', 'users.requestAssignees', 'users.withRoles', 'users.invitations', 'users.memberTypes', 'broadcasts.list', 'telegram.listGroups',
  ]);
  const missing = new Set();
  const pageErrors = [];
  const recordPath = `/requests/${record.id}`;
  let role = editor;
  let directoryUnavailable = false;
  let saveAttempts = 0;
  let confirmedReadLoss = 0;
  function recordPageError(error) { pageErrors.push(error.message); }
  function deny(route, deniedWorkspacePermission) {
    return route.fulfill({ status: 403, json: { error: { code: 'forbidden', message: 'Insufficient permission', details: { deniedWorkspacePermission } } } });
  }
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.unrouteAll({ behavior: 'wait' });
  page.on('pageerror', recordPageError);
  await page.route('**/api/**', async (route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname;
    if (path === '/api/auth/get-session') {
      return route.fulfill({ json: { session: { id: 'authority-session', userId: user.id, expiresAt: '2099-01-01T00:00:00Z' }, user } });
    }
    const key = path.startsWith('/api/platform/') ? `${path.split('/').pop()}.${request.postDataJSON().operation}` : path;
    const workspaceId = request.headers()['x-moc-workspace'];
    if (workspaceId === source.id && !role) {
      confirmedReadLoss += 1;
      return deny(route, key.startsWith('discussion.') ? 'can_read' : 'membership');
    }
    let json;
    if (key === 'workspaces.directory') {
      if (directoryUnavailable) return route.fulfill({ status: 503, json: { error: { code: 'unavailable', message: 'Directory unavailable' } } });
      const workspaces = role ? [source, other] : [other];
      json = { workspaces, memberships: workspaces.map((workspace) => ({ workspaceId: workspace.id, userId: user.id, role: workspace.id === source.id ? role : viewer })) };
    } else if (key === 'workspaces.resolveRecordWorkspace') json = role ? source.id : null;
    else if (key === 'users.getProfile') json = { ...user, avatarUrl: null, telegramChatId: null };
    else if (key === 'users.getPreferences') json = { defaultCalendarView: 'week', overviewItemKinds: ['request'] };
    else if (key === 'requests.getById') json = workspaceId === source.id ? record : null;
    else if (key === 'requests.list') json = workspaceId === source.id ? [record] : [];
    else if (key === 'requests.listCategories') json = [{ id: 'video', key: 'video', name: 'Video', description: null, active: true }];
    else if (key === 'requests.save') {
      saveAttempts += 1;
      if (!role?.can_update) return deny(route, 'can_update');
      throw new Error('The denied save unexpectedly ran with update permission.');
    } else if (key === 'discussion.listActivity' || key === 'discussion.listComments') json = { items: [], nextCursor: null };
    else if (key === 'streams.getYouTubeConnection' || key === 'streams.getZoomConnection') json = null;
    else if (key === 'dailyQuotes.getDaily') json = { quote: null, date: '2026-11-18', timezone: 'Africa/Johannesburg', overridden: false };
    else if (key === 'push.config') json = { enabled: false, publicKey: null };
    else if (key === 'notification-settings.get') json = { workspaceId, timezone: 'Africa/Johannesburg', dateFormat: 'day-month-year-time' };
    else if (emptyOperations.has(key)) json = [];
    else {
      missing.add(key);
      return route.fulfill({ status: 500, json: { error: { code: 'fixture_missing', message: key } } });
    }
    return route.fulfill({ json });
  });

  const savedTitle = page.getByRole('heading', { name: record.title, exact: true });
  const disabledTitle = page.locator('button[aria-label="Edit Request title"]:disabled');
  const draftField = page.getByRole('textbox', { name: 'Requested by', exact: true });
  const save = page.getByRole('button', { name: 'Save', exact: true });
  const draftValue = 'Unsaved request edit';
  const draftPreview = page.getByText(draftValue, { exact: true });
  const guard = page.getByRole('dialog').filter({ hasText: 'Unsaved changes' });
  const remainingWorkspace = page.getByRole('button', { name: /^Account menu for.*Current workspace: Remaining team$/ });

  async function recheckOnFocus() {
    const response = page.waitForResponse((result) => result.url().endsWith('/api/platform/workspaces') && result.request().postDataJSON().operation === 'directory');
    await page.evaluate(() => window.dispatchEvent(new Event('focus')));
    await response;
  }

  async function expectReadOnlyDraft() {
    await disabledTitle.waitFor();
    await draftPreview.waitFor();
    if (await save.count()) throw new Error('Save remained available without update permission.');
  }

  try {
    await page.goto(`${origin}${recordPath}`);
    await savedTitle.waitFor();
    await draftField.fill(draftValue);
    await save.waitFor();
    role = viewer;
    await recheckOnFocus();
    await expectReadOnlyDraft();
    await page.getByRole('link', { name: 'Back to requests', exact: true }).click();
    await guard.waitFor();
    if (await guard.getByRole('button', { name: 'Save changes', exact: true }).count()) throw new Error('The navigation guard offered to save without permission.');
    await guard.getByRole('button', { name: 'Cancel', exact: true }).click();
    await guard.waitFor({ state: 'hidden' });
    await draftPreview.waitFor();

    role = editor;
    await recheckOnFocus();
    await save.waitFor();
    if (await draftField.inputValue() !== draftValue) throw new Error('Restored editing access lost the draft.');
    directoryUnavailable = true;
    role = viewer;
    await save.click();
    await expectReadOnlyDraft();
    if (saveAttempts !== 1) throw new Error('The save did not receive exactly one server denial.');

    role = null;
    // Interaction rechecks access, but a background recheck can unmount the request before the click lands.
    // Either path ends in the same confirmed read loss, which the assertions below require.
    await page.getByRole('tab', { name: 'Comments', exact: true }).click({ timeout: 3_000 }).catch(error => { if (error.name !== 'TimeoutError') throw error; });
    await remainingWorkspace.waitFor();
    await page.getByRole('heading', { name: 'Request not found', exact: true }).waitFor();
    if (confirmedReadLoss === 0 || await savedTitle.count() || await draftPreview.count() || await page.getByText(record.what, { exact: true }).count()) {
      throw new Error('Confirmed read loss left the private request mounted.');
    }

    directoryUnavailable = false;
    role = viewer;
    await page.goto(`${origin}${recordPath}?workspace=${source.id}`);
    await savedTitle.waitFor();
    role = null;
    await recheckOnFocus();
    await remainingWorkspace.waitFor();
    await page.getByRole('heading', { name: 'Workspace unavailable', exact: true }).waitFor();
    if (await savedTitle.count() || await page.getByText(record.who, { exact: true }).count()) throw new Error('A linked request stayed mounted after the directory removed its workspace.');

    if (missing.size || pageErrors.length) throw new Error(JSON.stringify({ missing: [...missing], pageErrors }));
    return { focusedDowngrade: true, deniedWritePreservedDraft: true, deniedReadRemovedSnapshot: true, linkedDirectoryRemoval: true };
  } finally {
    page.off('pageerror', recordPageError);
    await page.unrouteAll({ behavior: 'wait' });
  }
}
