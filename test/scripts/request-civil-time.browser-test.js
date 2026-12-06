// Run against the isolated Request app. Tracking and creation use local API fixtures.
async (initialPage) => {
  const origin = new URL(initialPage.url()).origin;
  if (!/^http:\/\/127\.0\.0\.1:\d+$/.test(origin)) throw new Error('Use an isolated loopback preview.');
  const context = await initialPage.context().browser().newContext({ timezoneId: 'America/New_York', viewport: { width: 390, height: 844 }, hasTouch: true });
  const page = await context.newPage();
  const original = '2027-11-07T06:30:45.654321Z';
  const expectedReturnAt = '2027-11-07T07:30:43.123456Z';
  const metadata = { id: '00000000-0000-4000-8000-000000000001', createdAt: '2026-11-19T03:00:00Z', updatedAt: '2026-11-19T03:00:00Z' };
  const request = { ...metadata, type: 'request', trackingCode: 'REQ-123456ABCDEF', title: 'Livestream request', status: 'not_started', category: 'video', categoryName: 'Video', dueDate: original, requestedBy: 'Alex', who: 'Crew', what: 'Record the service', whenText: 'Sunday', whereText: 'Hall', why: 'Archive', how: 'Camera', flow: 'Setup' };
  const booking = { ...metadata, type: 'booking', trackingCode: 'BKG-123456ABCDEF', title: 'Camera kit', status: 'booked', bookedBy: 'Alex', checkedOutAt: original, expectedReturnAt, returnedAt: null, requestedEquipment: ['Tripod'], otherEquipment: '', items: [] };
  const creates = [];
  const updates = [];
  const pageErrors = [];
  const unexpected = [];
  page.on('pageerror', error => pageErrors.push(error.message));
  await page.clock.setFixedTime(new Date('2026-11-19T05:00:00Z'));
  await context.route('**/*', route => new URL(route.request().url()).origin === origin ? route.continue() : route.abort());
  await page.route('**/api/**', async route => {
    const incoming = route.request();
    const path = new URL(incoming.url()).pathname;
    if (path.startsWith('/api/notify/')) return route.fulfill({ json: { ok: true } });
    const body = incoming.postDataJSON();
    if (path === '/api/platform/publicSubmissions') {
      if (body.operation === 'listRequestCategories') return route.fulfill({ json: [{ value: 'video', label: 'Video' }] });
      if (body.operation === 'submitRequest') {
        creates.push(body.input.data);
        return route.fulfill({ json: { id: request.id, trackingCode: request.trackingCode, title: 'DST request' } });
      }
      if (body.operation === 'listEquipmentKits') return route.fulfill({ json: [] });
      if (body.operation === 'submitBooking') {
        creates.push(body.input.data);
        return route.fulfill({ json: { bookingId: booking.id, trackingCode: booking.trackingCode, title: 'DST equipment' } });
      }
    }
    if (path === '/api/public/submissions') {
      const record = body.trackingCode === request.trackingCode ? request : booking;
      if (incoming.method() === 'PATCH') {
        updates.push(body.data);
        Object.assign(record, body.data, { updatedAt: '2026-11-19T03:01:00Z' });
      }
      return route.fulfill({ json: { submission: record } });
    }
    unexpected.push(path);
    return route.fulfill({ status: 404, json: { message: 'Unexpected API fixture route' } });
  });

  function equals(actual, expected, label) {
    if (actual !== expected) throw new Error(`${label}: expected ${expected}, got ${actual}`);
  }

  async function fill(label, value) {
    await page.getByLabel(label, { exact: true }).fill(value);
  }

  async function rejectGap(dateLabel, timeLabel, button, writes) {
    const count = writes.length;
    await fill(dateLabel, '2027-03-14');
    await fill(timeLabel, '02:30');
    await button.press('Enter');
    const time = page.getByLabel(timeLabel, { exact: true });
    await page.waitForFunction(label => document.activeElement?.getAttribute('aria-label') === label, timeLabel);
    equals(await time.inputValue(), '02:30', 'Kept the typed wall-clock time');
    equals(await time.getAttribute('aria-invalid'), 'true', 'Exposed the invalid input');
    await page.getByText('This date and time doesn’t exist in your time zone. Choose another time.', { exact: true }).first().waitFor();
    equals(writes.length, count, 'Blocked the write');
    await time.fill('03:30');
  }

  async function openTracking(record) {
    await page.goto(origin + '/track');
    await fill('Tracking code', record.trackingCode);
    await page.getByRole('button', { name: 'Search' }).press('Enter');
    await page.getByRole('button', { name: 'Edit details' }).tap();
  }

  try {
    const next = page.getByRole('button', { name: 'Next', exact: true });
    const submit = page.getByRole('button', { name: 'Submit', exact: true });
    const save = page.getByRole('button', { name: 'Save changes', exact: true });
    const corrected = '2027-03-14T07:30:00.000Z';

    await page.goto(origin + '/request');
    await fill('Title', 'DST request');
    await fill('Requested by', 'Alex');
    await rejectGap('Due date date', 'Due date time', next, creates);
    await next.press('Enter');
    for (const field of ['Who', 'What', 'When', 'Where', 'Why', 'How']) await page.getByRole('textbox', { name: field, exact: true }).fill(`Details for ${field}`);
    await next.press('Enter');
    await next.press('Enter');
    await page.getByRole('group', { name: 'Review request' }).getByText(/03:30/).waitFor();
    await submit.tap();
    await page.getByRole('heading', { name: 'Submission received' }).waitFor();
    equals(creates[0].dueDate, corrected, 'New Request matches review');

    await page.goto(origin + '/booking');
    await fill('Title', 'DST equipment');
    await fill('Requested by', 'Alex');
    await fill('Expected return date', '2027-03-14');
    await fill('Expected return time', '06:00');
    await rejectGap('Checkout date', 'Checkout time', next, creates);
    await next.press('Enter');
    await page.getByRole('button', { name: 'Increase Wireless Microphone', exact: true }).tap();
    await next.press('Enter');
    await page.getByRole('group', { name: 'Review equipment request' }).getByText(/03:30/).waitFor();
    await submit.tap();
    await page.getByRole('heading', { name: 'Submission received' }).waitFor();
    equals(creates[1].checkedOutAt, corrected, 'New Booking matches review');
    equals(creates[1].expectedReturnAt, '2027-03-14T10:00:00.000Z', 'New Booking return remains in local time');

    for (const record of [request, booking]) {
      const isRequest = record.type === 'request';
      const title = record.title + ' revised';
      await openTracking(record);
      await fill('Title', title);
      await save.tap();
      await page.getByRole('button', { name: 'Edit details' }).waitFor();
      equals(updates.at(-1)[isRequest ? 'dueDate' : 'checkedOutAt'], original, `Unchanged ${record.type} keeps the original repeated-hour timestamp`);
      if (!isRequest) equals(updates.at(-1).expectedReturnAt, expectedReturnAt, 'Unchanged Booking return keeps microseconds');

      await page.getByRole('button', { name: 'Edit details' }).tap();
      await rejectGap(isRequest ? 'Due date date' : 'Checkout date', isRequest ? 'Due date time' : 'Checkout time', save, updates);
      await save.tap();
      await page.getByRole('button', { name: 'Edit details' }).waitFor();
      equals(updates.at(-1)[isRequest ? 'dueDate' : 'checkedOutAt'], corrected, `Corrected tracking ${record.type} sends the expected instant`);
      if (!isRequest) equals(updates.at(-1).expectedReturnAt, expectedReturnAt, 'Booking checkout edit keeps the original return');
    }

    if (pageErrors.length || unexpected.length) throw new Error(JSON.stringify({ pageErrors, unexpected }));
    return { creates, updates };
  } catch (error) {
    const detail = { url: page.url(), pageErrors, unexpected, creates: creates.length, updates: updates.length };
    throw new Error(`${error.message}\n${JSON.stringify(detail)}`);
  } finally {
    await context.close();
  }
}
