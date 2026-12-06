async (page) => {
  const origin = new URL(page.url()).origin
  if (!/^http:\/\/127\.0\.0\.1:\d+$/.test(origin)) throw new Error('Use an isolated loopback preview.')
  const context = await page.context().browser().newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' })
  const bookingId = '00000000-0000-4000-8000-000000000091'
  const itemId = '00000000-0000-4000-8000-000000000092'
  const equipmentId = '00000000-0000-4000-8000-000000000093'
  const viewer = { userId: 'fixture-operator', name: 'Fixture operator', canUpdate: true }
  const equipment = [{ id: itemId, equipmentId, name: 'Fixture camera', serialNumber: 'CAM-1', category: 'Camera' }]
  const states = {
    booked: { status: { value: 'booked', label: 'Booked', color: 'yellow' }, action: { action: 'check_out', label: 'Check out', style: 'primary' } },
    checked_out: { status: { value: 'checked_out', label: 'Checked out', color: 'blue' }, action: { action: 'return', label: 'Return', style: 'success' } },
    returned: { status: { value: 'returned', label: 'Returned', color: 'green' }, action: null },
  }
  const writes = []
  const receipts = new Set()
  const failures = []
  let persisted = 'booked'
  let held = null
  let loseScanReply = false
  function snapshot() {
    const { status, action } = states[persisted]
    const detail = { kind: 'booking', id: bookingId, title: 'Camera booking', trackingCode: null, status, fields: [], actions: action ? [action] : [], equipment, scanMode: action?.action ?? null }
    return { ok: true, viewer, detail }
  }
  await context.route('**/*', async route => {
    const url = new URL(route.request().url())
    if (url.origin !== origin) return route.abort()
    if (!url.pathname.startsWith('/api/')) return route.continue()
    const request = route.request()
    const input = request.method() === 'POST' ? request.postDataJSON() : null
    if (url.pathname !== '/api/telegram/mini-app' || input?.initData !== 'signed-booking-fixture') {
      failures.push('Unexpected API request ' + url.pathname)
      return route.fulfill({ status: 400, json: {} })
    }
    if (input.op === 'view' && input.target.id === bookingId) return route.fulfill({ json: snapshot() })
    writes.push(input)
    const isScan = input.op === 'booking.scan_complete'
    const action = isScan ? input.mode : input.action
    const valid = isScan
      ? input.bookingId === bookingId && input.scannedItemIds.join(',') === itemId && /^[a-f0-9-]{36}$/i.test(input.idempotencyKey)
      : input.op === 'action' && input.entityType === 'booking' && input.entityId === bookingId
    const replay = isScan && receipts.has(input.idempotencyKey)
    if (!valid || (!replay && states[persisted].action?.action !== action)) {
      failures.push('Unexpected booking write ' + JSON.stringify(input))
      return route.fulfill({ status: 409, json: { ok: false, error: 'invalid_transition', message: 'The booking has changed.' } })
    }
    if (!replay) {
      persisted = action === 'check_out' ? 'checked_out' : 'returned'
      if (isScan) receipts.add(input.idempotencyKey)
    }
    const response = snapshot()
    const gate = held
    held = null
    if (gate) {
      gate.captured.resolve(response.detail.status.value)
      await gate.release.promise
    }
    if (isScan && loseScanReply) {
      loseScanReply = false
      return route.fulfill({ status: 503, json: { ok: false, error: 'invalid', message: 'The scan reply was lost. Try again.' } })
    }
    return route.fulfill({ json: response })
  })
  await context.addInitScript(({ bookingId, equipmentId }) => {
    const noop = () => {}
    let onScan = null
    window.fixtureScan = () => onScan(JSON.stringify({ id: equipmentId, name: 'Fixture camera', serialNumber: 'CAM-1' }))
    window.Telegram = { WebApp: {
      initData: 'signed-booking-fixture', initDataUnsafe: { start_param: 'bk_' + bookingId }, colorScheme: 'light', themeParams: {},
      ready: noop, expand: noop, close: noop, onEvent: noop, offEvent: noop, showAlert: noop,
      HapticFeedback: { impactOccurred: noop, notificationOccurred: noop, selectionChanged: noop },
      BackButton: { show: noop, hide: noop, onClick: noop, offClick: noop },
      showScanQrPopup: (_, callback) => { onScan = callback }, closeScanQrPopup: () => { onScan = null },
    } }
  }, { bookingId, equipmentId })
  const booking = await context.newPage()
  booking.on('pageerror', error => failures.push(error.message))
  const checkOut = booking.getByRole('button', { name: 'Check out', exact: true })
  const returnButton = booking.getByRole('button', { name: 'Return', exact: true })
  const scan = booking.getByRole('button', { name: 'Scan items', exact: true })
  const returned = booking.getByText('Returned', { exact: true })
  const notification = booking.getByRole('region', { name: 'Notifications', exact: true })
  const disabled = booking.locator(':disabled')
  async function openBooked() {
    persisted = 'booked'
    await booking.goto(origin + '/tg', { waitUntil: 'domcontentloaded' })
    await checkOut.waitFor()
  }
  async function scanItem() {
    await scan.click()
    await booking.evaluate(() => window.fixtureScan())
  }
  async function verifyHeld(gate, currentStatus, expectedWriteCount, alternative) {
    if (await gate.captured.promise !== currentStatus) throw new Error('The write did not commit before the response was held.')
    await alternative.and(disabled).waitFor()
    await scan.and(disabled).waitFor()
    await alternative.evaluate(button => button.click())
    await scan.evaluate(button => button.click())
    if (writes.length !== expectedWriteCount) throw new Error('A competing booking operation reached the server.')
  }
  try {
    await openBooked()
    await checkOut.click()
    await returnButton.click()
    await returned.waitFor()

    await openBooked()
    const scanGate = { captured: Promise.withResolvers(), release: Promise.withResolvers() }
    held = scanGate
    const before = writes.length
    await scanItem()
    try {
      await verifyHeld(scanGate, 'checked_out', before + 1, checkOut)
      await booking.getByText('Booked', { exact: true }).waitFor()
      await booking.screenshot({ path: 'output/playwright/mini-app-booking-scan-held.png' })
    } finally {
      scanGate.release.resolve()
    }
    await returnButton.waitFor()
    if (!await returnButton.isEnabled()) throw new Error('Return stayed disabled after the checkout reply.')
    const returnGate = { captured: Promise.withResolvers(), release: Promise.withResolvers() }
    held = returnGate
    await returnButton.click()
    try {
      await verifyHeld(returnGate, 'returned', before + 2, returnButton)
      await booking.getByText('Checked out', { exact: true }).waitFor()
    } finally {
      returnGate.release.resolve()
    }
    await returned.waitFor()
    if (await returnButton.count() || await scan.count()) throw new Error('Returned booking still offered a return workflow.')
    if (await booking.evaluate(() => document.documentElement.scrollWidth > innerWidth)) throw new Error('Booking detail overflowed the mobile viewport.')
    await booking.screenshot({ path: 'output/playwright/mini-app-booking-returned.png' })
    await booking.reload()
    await returned.waitFor()
    if (await returnButton.count() || await scan.count()) throw new Error('Reload showed a stale return workflow.')

    await openBooked()
    loseScanReply = true
    await scanItem()
    await notification.getByText('The scan reply was lost. Try again.', { exact: true }).waitFor()
    const first = writes.at(-1)
    if (persisted !== 'checked_out' || !await checkOut.isEnabled()) throw new Error('The scan failure did not leave booking controls available.')
    await booking.keyboard.press('F6')
    await notification.getByRole('button', { name: 'Retry', exact: true }).click()
    await returnButton.waitFor()
    if (JSON.stringify(writes.at(-1)) !== JSON.stringify(first)) throw new Error('The scan retry replaced its original submission.')
    await scanItem()
    await returned.waitFor()
    if (writes.at(-1).mode !== 'return' || writes.at(-1).idempotencyKey === first.idempotencyKey) throw new Error('Return scanning did not get a fresh submission ID.')
    if (persisted !== 'returned' || failures.length) throw new Error(JSON.stringify({ persisted, failures }))
    return { viewport: '390 × 844', writes: writes.map(write => write.action ?? 'scan.' + write.mode), failures }
  } finally {
    await context.close()
  }
}
