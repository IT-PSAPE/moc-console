// Exercise cold Equipment links, workspace resolution, and the warm split view.
async (initialPage) => {
  const origin = new URL(initialPage.url()).origin;
  if (!/^http:\/\/127\.0\.0\.1:\d+$/.test(origin)) throw new Error('Use an isolated loopback preview.');
  const home = { id: 'c9ef1f6e-b577-4c33-a05d-2bdb17a39f8f', name: 'Media team', slug: 'media-team', description: null };
  const source = { id: '9a9648a9-0ccf-4cc7-87c0-3dd67a32eea3', name: 'Studio team', slug: 'studio-team', description: null };
  const user = { id: 'equipment-link-user', email: 'equipment@example.test', name: 'Equipment', surname: 'Tester', emailVerified: true, image: null };
  const role = { id: 'editor', name: 'Editor', can_create: true, can_read: true, can_update: true, can_delete: true, can_manage_roles: false };
  const stamp = '2026-11-19T08:00:00.123456Z';
  let camera = { id: 'cd5878ad-1489-4207-a8ea-1d4a63b51c37', name: 'Main production camera', serialNumber: 'CAM-1', category: 'camera', status: 'available', location: 'Main store', lastActiveDate: stamp, bookedBy: null, thumbnail: null, updatedAt: stamp };
  const remoteCamera = { ...camera, id: '8ad58263-c984-4ed6-8b0e-711edc23fedb', name: 'Studio team camera', serialNumber: 'CAM-2' };
  const bookingItem = { id: 'e8b3a8a5-1d6e-4b0e-9b0b-9f2f0f2b1c01', equipmentId: camera.id, equipmentName: camera.name, serialNumber: camera.serialNumber, equipmentCategory: 'camera', equipmentThumbnail: null };
  const bookingFor = (id, title, status, items) => ({ id, trackingCode: id.slice(0, 8).toUpperCase(), title, bookedBy: 'Media team', checkedOutDate: new Date(Date.now() + 86_400_000).toISOString(), expectedReturnAt: new Date(Date.now() + 172_800_000).toISOString(), returnedDate: status === 'returned' ? stamp : null, duration: '1 day', status, items, createdAt: stamp, updatedAt: stamp });
  const upcomingBooking = bookingFor('0b1c7f0e-6d52-4a43-8f2b-6e0d2b2f7a11', 'Wednesday camera shoot', 'booked', [bookingItem]);
  const returnedBooking = bookingFor('7f5d3c2a-90b1-4a77-bd05-2c8a5f4e9b22', 'Returned camera shoot', 'returned', [bookingItem]);
  const otherBooking = bookingFor('c4a9e6d1-35f7-4e08-a1c3-8b7d6e5f4a33', 'Unrelated lighting kit', 'booked', [{ ...bookingItem, id: 'b1c2d3e4-f5a6-4b7c-8d9e-0a1b2c3d4e5f', equipmentId: '5e6f7a8b-9c0d-4e1f-a2b3-c4d5e6f7a8b9', equipmentName: 'Light panel' }]);
  const bookingReads = [];
  let bookingsUnavailable = true;
  let pendingBookingsRead;
  let finishBookingsRead;
  let holdNextBookingsRead = false;
  const missingId = '461fe955-4760-4708-9b6d-c4cfbbbcf940';
  const empty = new Set(['requests.listCategories', 'requests.list', 'requests.listArchived', 'requests.listAssignedIds', 'requests.listAssignees', 'venueBookings.list']);
  const unexpected = new Set();
  const errors = [];
  const reads = [];
  let detailUnavailable = true;
  let inventoryUnavailable = true;
  let sourceReadable = true;
  const context = await initialPage.context().browser().newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, reducedMotion: 'reduce' });
  await context.addInitScript(workspaceId => localStorage.setItem('currentWorkspaceId', workspaceId), home.id);
  await context.route('**/*', route => new URL(route.request().url()).origin === origin ? route.continue() : route.abort());
  const page = await context.newPage();
  page.on('pageerror', error => errors.push(error.message));

  function fail(route, status, code, message) {
    return route.fulfill({ status, json: { error: { code, message } } });
  }

  await page.route('**/api/**', async route => {
    const request = route.request();
    const path = new URL(request.url()).pathname;
    if (path === '/api/auth/get-session') return route.fulfill({ json: { user, session: { id: 'equipment-link-session', userId: user.id, expiresAt: '2099-01-01T00:00:00Z' } } });
    const { operation, input } = request.postDataJSON() ?? {};
    const key = `${path.split('/').at(-1)}.${operation}`;
    const workspaceId = request.headers()['x-moc-workspace'] ?? null;
    let json;
    if (key === 'workspaces.directory') {
      json = { workspaces: [home, source], memberships: [{ workspaceId: home.id, userId: user.id, role }, { workspaceId: source.id, userId: user.id, role: { ...role, can_read: sourceReadable } }] };
    } else if (key === 'users.getProfile') json = { ...user, avatarUrl: null, telegramChatId: null };
    else if (key === 'users.getPreferences') json = { defaultCalendarView: 'week' };
    else if (key === 'equipment.list') {
      reads.push([key, workspaceId]);
      if (inventoryUnavailable) return fail(route, 503, 'unavailable', 'Inventory unavailable');
      json = workspaceId === home.id ? [camera] : [remoteCamera];
    } else if (key === 'equipment.getById') {
      reads.push([key, workspaceId, input.id]);
      if (input.id === 'invalid-link') return fail(route, 400, 'invalid_input', 'Invalid id');
      if (detailUnavailable) return fail(route, 503, 'unavailable', 'Camera unavailable');
      json = workspaceId === home.id && input.id === camera.id ? camera : workspaceId === source.id && sourceReadable && input.id === remoteCamera.id ? remoteCamera : null;
    } else if (key === 'bookings.list') {
      bookingReads.push(workspaceId);
      if (holdNextBookingsRead) {
        holdNextBookingsRead = false;
        await pendingBookingsRead;
      }
      if (bookingsUnavailable) return fail(route, 503, 'unavailable', 'Bookings unavailable');
      json = workspaceId === home.id ? [upcomingBooking, returnedBooking, otherBooking] : [];
    } else if (key === 'equipment.update') {
      if (workspaceId !== home.id || input.equipment.id !== camera.id || input.equipment.updatedAt !== camera.updatedAt) throw new Error('Equipment save lost its workspace or record version.');
      camera = { ...camera, ...input.equipment, updatedAt: '2026-11-19T08:00:01.123456Z' };
      json = camera;
    } else if (key === 'workspaces.resolveRecordWorkspace') {
      reads.push([key, workspaceId, input.kind, input.id]);
      json = input.kind === 'equipment' && input.id === remoteCamera.id && sourceReadable ? source.id : null;
    } else if (key === 'discussion.listComments' || key === 'discussion.listActivity') json = { items: [], nextCursor: null };
    else if (empty.has(key)) json = [];
    else { unexpected.add(key); return fail(route, 500, 'fixture_missing', key); }
    return route.fulfill({ json });
  });

  // The innermost section holding the Bookings heading; outer page sections also contain it.
  function bookings() { return page.locator('section').filter({ has: heading('Bookings') }).last(); }

  function heading(name) { return page.getByRole('heading', { name, exact: true }); }

  function expectReads(label, expected) {
    const actual = reads.splice(0);
    if (JSON.stringify(actual) !== JSON.stringify(expected)) throw new Error(`${label} used unexpected reads: ${JSON.stringify(actual)}`);
  }

  function holdBookingsRead() {
    holdNextBookingsRead = true;
    pendingBookingsRead = new Promise(resolve => { finishBookingsRead = resolve; });
  }

  function releaseBookingsRead() {
    finishBookingsRead?.();
    finishBookingsRead = undefined;
    pendingBookingsRead = undefined;
  }

  try {
    await page.goto(`${origin}/equipment/${camera.id}`);
    const loadError = page.getByRole('alert').filter({ hasText: "Couldn't load equipment" });
    await loadError.getByText('Camera unavailable', { exact: true }).waitFor();
    const retry = loadError.getByRole('button', { name: 'Retry', exact: true });
    if (await retry.count() !== 1) throw new Error('Direct detail failure did not expose one Retry action.');
    detailUnavailable = false;
    holdBookingsRead();
    await retry.click();
    await heading(camera.name).waitFor();
    const bookingsSection = bookings();
    if (await bookingsSection.getAttribute('aria-busy') !== 'true') throw new Error('Cold bookings section is not exposed as busy.');
    if (await bookingsSection.getByRole('status').count() !== 1) throw new Error('Cold bookings section does not announce loading once.');
    const coldSkeletons = bookingsSection.locator('[data-slot="skeleton"]');
    if (await coldSkeletons.count() !== 4) throw new Error('Cold bookings section does not render its title and metadata skeletons.');
    if (await bookingsSection.getByText('Free', { exact: true }).count()) throw new Error('An empty Free state flashed while bookings were loading.');
    for (const skeleton of await coldSkeletons.all()) {
      if (await skeleton.getAttribute('aria-hidden') !== 'true') throw new Error('A decorative booking skeleton is exposed to assistive technology.');
    }
    await heading('QR code').waitFor();
    for (const name of ['Download', 'Print', 'Copy']) await page.getByRole('button', { name, exact: true }).waitFor();
    await page.screenshot({ path: 'output/playwright/equipment-bookings-loading-390.png', animations: 'disabled' });
    releaseBookingsRead();
    expectReads('Cold detail and Retry', [['equipment.getById', home.id, camera.id], ['equipment.getById', home.id, camera.id]]);
    const notifications = page.getByRole('region', { name: 'Notifications', exact: true });
    const bookingsError = notifications.getByRole('dialog').filter({ hasText: "Couldn't load bookings" });
    await bookingsError.getByText('Bookings unavailable', { exact: true }).waitFor();
    const retryBookings = bookingsError.getByRole('button', { name: 'Retry', exact: true });
    if (await retryBookings.count() !== 1) throw new Error('Bookings failure notification did not expose one Retry action.');
    bookingsUnavailable = false;
    holdBookingsRead();
    await retryBookings.click();
    await bookingsSection.locator('[data-slot="skeleton"]').first().waitFor();
    if (await bookingsSection.getAttribute('aria-busy') !== 'true') throw new Error('Retried bookings section is not exposed as busy.');
    if (await bookingsSection.locator('[data-slot="skeleton"]').count() !== 4) throw new Error('Retried bookings section does not retain its skeleton while the read is held.');
    if (await bookingsSection.getByText('Free', { exact: true }).count()) throw new Error('An empty Free state flashed during the held booking retry.');
    releaseBookingsRead();
    const upcomingLink = bookingsSection.getByRole('link', { name: upcomingBooking.title, exact: true });
    await upcomingLink.waitFor();
    if (await upcomingLink.getAttribute('href') !== `/bookings/${upcomingBooking.id}`) throw new Error('The booking row does not link to its booking.');
    await bookingsSection.getByText('Booked', { exact: true }).waitFor();
    if (await bookingsSection.getByRole('link').count() !== 1) throw new Error('The Bookings section listed a returned or unrelated booking.');

    await page.goto(`${origin}/equipment/${remoteCamera.id}`);
    await heading(remoteCamera.name).waitFor();
    await bookings().getByText('Free', { exact: true }).waitFor();
    if (new URL(page.url()).searchParams.get('workspace') !== source.id) throw new Error('The old link did not select the authorized workspace.');
    expectReads('Legacy link', [['equipment.getById', home.id, remoteCamera.id], ['workspaces.resolveRecordWorkspace', null, 'equipment', remoteCamera.id], ['equipment.getById', source.id, remoteCamera.id]]);

    await page.goto(`${origin}/equipment/${remoteCamera.id}?workspace=${source.id}`);
    await heading(remoteCamera.name).waitFor();
    expectReads('Explicit workspace link', [['equipment.getById', source.id, remoteCamera.id]]);

    sourceReadable = false;
    await page.goto(`${origin}/equipment/${remoteCamera.id}?workspace=${source.id}`);
    await heading('Workspace unavailable').waitFor();
    expectReads('Unreadable workspace link', []);

    await page.goto(`${origin}/equipment/${missingId}`);
    await heading('Equipment not found').waitFor();
    expectReads('Missing record', [['equipment.getById', home.id, missingId]]);

    await page.goto(`${origin}/equipment/invalid-link`);
    await heading('Equipment not found').waitFor();
    expectReads('Invalid old link', [['equipment.getById', home.id, 'invalid-link']]);

    inventoryUnavailable = false;
    await page.setViewportSize({ width: 1440, height: 1000 });
    await page.goto(`${origin}/equipment`);
    await page.getByRole('button', { name: /^Main production camera/ }).click();
    await page.getByRole('region', { name: 'Equipment details' }).getByRole('link', { name: upcomingBooking.title, exact: true }).waitFor();
    await page.getByRole('button', { name: 'Open full page', exact: true }).click();
    await heading(camera.name).waitFor();
    expectReads('Warm split-to-detail navigation', [['equipment.list', home.id]]);

    const location = page.getByRole('textbox', { name: 'Equipment location', exact: true });
    await location.fill('New equipment store');
    await page.getByRole('button', { name: 'Save', exact: true }).click();
    await page.getByText('Equipment saved', { exact: true }).waitFor();
    await page.getByRole('link', { name: 'Back', exact: true }).click();
    const splitLocation = page.getByRole('region', { name: 'Equipment details' }).getByRole('textbox', { name: 'Equipment location' });
    await splitLocation.waitFor();
    if (await splitLocation.inputValue() !== camera.location || camera.location !== 'New equipment store') throw new Error('The split view did not receive the saved Equipment details.');
    if (!bookingReads.length || bookingReads.some(workspaceId => workspaceId !== home.id && workspaceId !== source.id)) throw new Error(`Bookings were read outside the selected workspaces: ${JSON.stringify(bookingReads)}`);
    if (unexpected.size || errors.length) throw new Error(`Unexpected fixture calls or browser errors: ${[...unexpected, ...errors].join(', ')}`);
    return { passed: ['cold detail and retry read only the requested record', 'QR controls', 'bookings section delayed skeletons, retry, filtering and empty state', 'old and explicit workspace links', 'read denial and missing states', 'warm split and detail share saved equipment'] };
  } finally {
    await context.close();
  }
}
