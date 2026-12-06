async (page) => {
  const origin = new URL(page.url()).origin
  if (!/^http:\/\/127\.0\.0\.1:\d+$/.test(origin)) throw new Error('Use an isolated loopback server.')
  await page.unrouteAll({ behavior: 'ignoreErrors' })
  await page.evaluate(() => { localStorage.clear(); sessionStorage.clear() })
  const id = '00000000-0000-4000-8000-000000000003'
  const createdAt = '2026-11-18T12:00:00Z'
  const title = 'T'.repeat(120)
  const details = { Who: 'Camera operators', What: 'Record the whole service', When: 'Sunday morning', Where: 'Main auditorium', Why: 'Prepare the archive', How: 'Use the fixed cameras' }
  const flow = 'Set up\nRecord\nPack away'
  const records = new Map()
  const revisions = new Set()
  const patches = []
  const deletions = []
  let catalogUnavailable = false
  let slotsUnavailable = false
  let missingLookupGate = null
  let missingLookupRequests = 0
  let previousLookupGate = null
  const missingCode = 'REQ-MISSING11111'
  const offlineCode = 'REQ-OFFLINE11111'
  const previousCode = 'REQ-FIRST1234567'
  const nextCode = 'REQ-SECOND1234567'
  const errors = []
  const unexpected = []
  page.on('pageerror', error => errors.push(error.message))
  const base = { id, createdAt, updatedAt: createdAt }
  for (const [trackingCode, otherEquipment] of [['BKG-CUSTOM111111', ''], ['BKG-CLEAR1111111', 'Original other equipment']]) {
    records.set(trackingCode, { ...base, trackingCode, type: 'booking', status: 'booked', title: 'Camera kit', bookedBy: 'Media team', checkedOutAt: '2099-11-30T14:00:00Z', expectedReturnAt: '2099-11-30T15:00:00Z', returnedAt: null, requestedEquipment: ['Tripod'], otherEquipment, items: [] })
  }
  const venueCode = 'VEN-111111111111'
  records.set(venueCode, { ...base, trackingCode: venueCode, type: 'venue_booking', status: 'booked', title: 'Saved venue booking', requestedBy: 'Choir team', venueId: id, venueName: 'Main hall', venueDescription: null, eventId: id, eventName: 'Choir rehearsal', eventOther: null, timeZone: 'America/New_York', startsAt: '2099-11-30T14:00:00Z', endsAt: '2099-11-30T15:00:00Z', slotStarts: ['2099-11-30T14:00:00Z'], recurrence: null, occurrences: [] })

  await page.route('**/api/**', async route => {
    const request = route.request()
    const path = new URL(request.url()).pathname
    const body = request.method() === 'GET' ? null : request.postDataJSON()
    if (path === '/api/platform/publicSubmissions') {
      switch (body?.operation) {
        case 'listRequestCategories': return route.fulfill({ json: [{ value: 'video', label: 'Video production' }] })
        case 'getVenueCatalog': return route.fulfill(catalogUnavailable ? { status: 503, json: { error: 'Catalog offline' } } : { json: { venues: [{ id, name: 'Main hall', description: null }], timeZone: 'America/New_York' } })
        case 'listEquipmentKits': return route.fulfill({ json: [] })
        case 'listVenueEvents': return route.fulfill({ json: [{ id, name: 'Choir rehearsal', description: null }] })
        case 'getVenueAvailability': return route.fulfill(slotsUnavailable ? { status: 503, json: { error: 'Availability offline' } } : { json: [{ venueId: id, venueName: 'Main hall', slotStart: body.input.date + 'T14:00:00Z', slotEnd: body.input.date + 'T15:00:00Z', available: true, timeZone: 'America/New_York' }] })
        case 'submitRequest': {
          const trackingCode = 'REQ-SAVED1111111'
          records.set(trackingCode, { ...base, ...body.input.data, type: 'request', trackingCode, status: 'not_started', categoryName: 'Video production' })
          return route.fulfill({ json: { id, trackingCode, title: body.input.data.title } })
        }
      }
    }
    if (path === '/api/public/submissions') {
      if (request.method() === 'POST' && body.trackingCode === previousLookupGate?.code) await previousLookupGate.promise
      if (body.trackingCode === missingCode) {
        missingLookupRequests += 1
        await missingLookupGate
      }
      if (body.trackingCode === offlineCode) return route.fulfill({ status: 503, json: { error: { code: 'unavailable' } } })
      const record = records.get(body.trackingCode)
      if (!record) return route.fulfill({ status: 404, json: { error: 'Not found' } })
      if (request.method() === 'POST') return route.fulfill({ json: { submission: record } })
      if (request.method() === 'DELETE') {
        deletions.push(body)
        records.delete(body.trackingCode)
        return route.fulfill({ status: 204 })
      }
      if (request.method() === 'PATCH') {
        patches.push(body)
        if (record.type === 'booking' && !revisions.has(record.trackingCode)) {
          revisions.add(record.trackingCode)
          records.set(record.trackingCode, { ...record, otherEquipment: 'Remote spare cables', updatedAt: '2026-11-18T13:00:00Z' })
          return route.fulfill({ status: 409, json: { error: 'This submission changed elsewhere. Refresh it and try again.', code: 'stale' } })
        }
        const saved = { ...record, ...body.data, updatedAt: '2026-11-18T14:00:00Z' }
        records.set(record.trackingCode, saved)
        return route.fulfill({ json: { submission: saved } })
      }
    }
    if (path.startsWith('/api/notify/')) return route.fulfill({ json: { ok: true } })
    unexpected.push({ path, operation: body?.operation })
    return route.fulfill({ status: 404, json: { error: 'Fixture missing' } })
  })

  async function assertFocus(attribute, value) {
    await page.waitForFunction(({ attribute, value }) => document.activeElement?.getAttribute(attribute) === value, { attribute, value })
  }
  async function assertNoOverflow(label) {
    if (await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)) throw new Error(label + ' overflowed the viewport')
  }
  async function assertRouteHeading(heading, documentTitle) {
    await page.getByRole('heading', { name: heading, exact: true }).waitFor()
    await page.waitForFunction(name => document.activeElement?.matches('h1') && document.activeElement.textContent === name, heading)
    if (await page.title() !== documentTitle) throw new Error('Unexpected page title for ' + heading)
  }
  async function lookup(code) {
    await page.goto(origin + '/track')
    await page.getByRole('textbox', { name: 'Tracking code' }).fill(code)
    await page.getByRole('button', { name: 'Search', exact: true }).click()
  }

  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto(origin + '/request')
  await page.getByRole('textbox', { name: 'Title', exact: true }).fill(title)
  await page.getByRole('textbox', { name: 'Requested by', exact: true }).fill('Media team')
  await page.locator('#due-date-date').fill('2099-11-30')
  await page.locator('#due-date-time').fill('14:00')
  await page.getByRole('button', { name: 'Next', exact: true }).click()
  for (const [label, value] of Object.entries(details)) await page.getByRole('textbox', { name: label, exact: true }).fill(value)
  await page.getByRole('button', { name: 'Next', exact: true }).click()
  await page.getByRole('textbox', { name: 'Flow of events' }).fill(flow)
  await page.getByRole('button', { name: 'Next', exact: true }).click()
  await page.getByRole('button', { name: 'Submit', exact: true }).click()
  await page.getByRole('heading', { name: 'Submission received' }).waitFor()
  for (const width of [1440, 768, 481, 390, 320]) {
    await page.setViewportSize({ width, height: 844 })
    await assertNoOverflow('Confirmation at ' + width)
    const bounds = await page.getByRole('heading', { name: title }).boundingBox()
    if (!bounds || bounds.x < 0 || bounds.x + bounds.width > width) throw new Error('Confirmation title escapes its bounds')
  }
  await page.screenshot({ path: 'output/playwright/request-views-confirmation-320.png', fullPage: true })

  await lookup('REQ-SAVED1111111')
  await assertFocus('aria-label', 'Submission details')
  for (const value of [...Object.values(details), flow]) await page.getByText(value, { exact: true }).waitFor()
  for (const width of [320, 390, 481, 1440]) {
    await page.setViewportSize({ width, height: 844 })
    await assertNoOverflow('Saved Request at ' + width)
    if (width === 481) {
      const heading = await page.getByRole('heading', { name: 'Track submission' }).boundingBox()
      if (!heading || heading.width < 350) throw new Error('481px header stayed in cramped side-column layout')
      await page.screenshot({ path: 'output/playwright/request-views-tracking-481.png', fullPage: true })
    }
  }
  await page.getByRole('button', { name: 'Edit details', exact: true }).click()
  await assertFocus('id', 'title')
  const editor = page.getByRole('group', { name: 'Edit submission details', exact: true })
  const saveChanges = editor.getByRole('button', { name: 'Save changes', exact: true })
  await page.getByRole('textbox', { name: 'Who', exact: true }).fill('Updated camera operators')
  await page.getByRole('button', { name: 'Cancel', exact: true }).click()
  const unsaved = page.getByRole('dialog', { name: 'Unsaved changes', exact: true })
  await unsaved.getByRole('button', { name: 'Discard', exact: true }).click()
  await unsaved.waitFor({ state: 'hidden' })
  await assertFocus('data-tracking-edit', 'true')
  await page.getByText(details.Who, { exact: true }).waitFor()
  await page.getByRole('button', { name: 'Edit details', exact: true }).click()
  await page.getByRole('textbox', { name: 'Who', exact: true }).fill('Updated camera operators')
  await saveChanges.click()
  await assertFocus('data-tracking-edit', 'true')
  await page.getByText('Updated camera operators', { exact: true }).waitFor()

  await page.setViewportSize({ width: 390, height: 844 })
  for (const code of ['BKG-CUSTOM111111', 'BKG-CLEAR1111111']) {
    await lookup(code)
    await page.getByRole('button', { name: 'Edit details', exact: true }).click()
    await assertFocus('id', 'title')
    const tripod = page.getByRole('group', { name: 'Tripod', exact: true })
    if (await tripod.getByText('1', { exact: true }).count() !== 1) throw new Error('Legacy selected equipment is not selectable')
    if (await tripod.getByRole('status').count()) throw new Error('Each equipment row announces itself instead of one shared live region')
    await tripod.getByRole('button', { name: 'Decrease Tripod', exact: true }).click()
    await page.getByRole('status').filter({ hasText: 'Tripod: 0' }).waitFor()
    await page.getByRole('button', { name: 'Increase Camera', exact: true }).click()
    await page.getByRole('button', { name: 'Increase Camera', exact: true }).click()
    if (code === 'BKG-CLEAR1111111') await page.getByRole('checkbox', { name: 'Other', exact: true }).click()
    await saveChanges.click()
    await page.getByRole('button', { name: 'Load latest details', exact: true }).click()
    const other = page.getByRole('textbox', { name: 'Other equipment', exact: true })
    if (code === 'BKG-CUSTOM111111') {
      await page.getByText('Latest saved details loaded. Your edits are kept. Review the form before saving again.', { exact: true }).waitFor()
      if (await other.inputValue() !== 'Remote spare cables') throw new Error('Refreshed remote Other equipment stayed hidden')
      await page.screenshot({ path: 'output/playwright/request-views-remote-equipment-390.png', fullPage: true })
      await page.getByRole('checkbox', { name: 'Other', exact: true }).click()
    } else {
      const comparison = page.getByRole('region', { name: 'Resolve conflicting edits', exact: true })
      await comparison.getByText('Remote spare cables', { exact: true }).waitFor()
      await comparison.getByRole('button', { name: 'Keep mine for Other equipment', exact: true }).press('Enter')
      await comparison.waitFor({ state: 'hidden' })
      if (await other.count()) throw new Error('Choosing the local value restored explicitly cleared Other equipment')
    }
    await saveChanges.click()
    await page.getByRole('button', { name: 'Edit details', exact: true }).waitFor()
    const patch = patches.at(-1)
    if (patch.data.otherEquipment !== '' || patch.data.requestedEquipment.includes('Tripod') || !patch.data.requestedEquipment.includes('Camera') || patch.data.requestedEquipmentQuantities?.Camera !== 2) throw new Error('Saving picker changes retained hidden equipment')
  }

  await lookup(venueCode)
  await page.getByText('Choir rehearsal', { exact: true }).waitFor()
  const summary = page.getByRole('group', { name: 'Submission details', exact: true })
  if (!(await summary.innerText()).includes('09:00') || !(await summary.innerText()).includes('10:00')) throw new Error('Venue tracking uses visitor time instead of venue time')
  await page.screenshot({ path: 'output/playwright/request-views-venue-summary-390.png', fullPage: true })
  await page.getByRole('button', { name: 'Edit details', exact: true }).click()
  await assertFocus('id', 'requested-by')
  await page.getByRole('button', { name: 'Cancel', exact: true }).click()
  await assertFocus('data-tracking-edit', 'true')

  catalogUnavailable = true
  await page.goto(origin + '/venue')
  const catalogAlert = page.getByRole('alert').filter({ hasText: "Booking options couldn't be loaded" })
  await catalogAlert.waitFor({ timeout: 20000 })
  for (const width of [390, 1440]) {
    await page.setViewportSize({ width, height: 844 })
    const errorBounds = await catalogAlert.boundingBox()
    const venueLabelBounds = await page.getByText('Venue', { exact: true }).boundingBox()
    if (!errorBounds || !venueLabelBounds || venueLabelBounds.y - errorBounds.y - errorBounds.height > 40) throw new Error('Venue catalog recovery is detached from its fields')
    if (await page.getByLabel('Venue', { exact: true }).isEnabled()) throw new Error('Failed catalog looks ready for selection')
    await assertNoOverflow('Venue catalog failure at ' + width)
    await page.screenshot({ path: 'output/playwright/request-views-venue-catalog-error-' + width + '.png', fullPage: true })
  }
  catalogUnavailable = false
  await catalogAlert.getByRole('button', { name: 'Retry', exact: true }).click()
  await page.getByLabel('Venue', { exact: true }).click()
  slotsUnavailable = true
  await page.getByRole('option', { name: 'Main hall', exact: true }).click()
  const slotsAlert = page.getByRole('alert').filter({ hasText: "Availability couldn't be loaded" })
  await slotsAlert.waitFor({ timeout: 20000 })
  if (await page.getByText('No times available', { exact: true }).count()) throw new Error('Failed availability renders a false empty state')
  slotsUnavailable = false
  await slotsAlert.getByRole('button', { name: 'Retry', exact: true }).click()
  await page.getByRole('button', { name: '09:00', exact: true }).waitFor()

  await page.setViewportSize({ width: 320, height: 640 })
  await page.goto(origin + '/track')
  const codeInput = page.getByRole('textbox', { name: 'Tracking code', exact: true })
  const search = page.getByRole('button', { name: 'Search', exact: true })
  const missingStatus = page.getByRole('group', { name: 'Submission details', exact: true }).getByRole('status')
  const missHeading = page.getByRole('heading', { name: 'No submission found', exact: true })
  const lookupFailure = page.getByRole('alert')
  await missingStatus.evaluate(element => {
    let announcements = 0
    new MutationObserver(() => {
      if (element.querySelector('h2')) element.dataset.announcements = String(++announcements)
    }).observe(element, { childList: true, subtree: true, characterData: true })
  })
  await codeInput.fill(missingCode)
  await page.keyboard.press('Tab')
  const searchWidth = (await search.boundingBox()).width
  for (const attempt of [1, 2]) {
    let releaseMissingLookup
    missingLookupGate = new Promise(resolve => { releaseMissingLookup = resolve })
    try {
      await Promise.all([
        page.waitForRequest(request => request.url().endsWith('/api/public/submissions') && request.postDataJSON()?.trackingCode === missingCode),
        page.keyboard.press('Enter'),
      ])
      await search.and(page.locator('[aria-busy="true"][aria-disabled="true"]')).waitFor()
      if (Math.abs((await search.boundingBox()).width - searchWidth) > 1) throw new Error('The pending Search button changed width')
      if (!await search.evaluate(element => document.activeElement === element)) throw new Error('Search lost keyboard focus while pending')
      await page.keyboard.press('Enter')
      if (attempt === 1) await page.screenshot({ path: 'output/playwright/request-views-search-pending-320.png' })
      if (attempt === 2) {
        await page.keyboard.press('Shift+Tab')
        await page.keyboard.press('End')
        await page.keyboard.press('Space')
        if (await codeInput.inputValue() !== missingCode + ' ') throw new Error('A pending lookup blocked editing the tracking code')
      }
      releaseMissingLookup()
      await missHeading.waitFor()
      const focusTarget = attempt === 1 ? search : codeInput
      if (!await focusTarget.evaluate(element => document.activeElement === element)) throw new Error('Missing lookup moved keyboard focus')
      if (await missingStatus.getAttribute('data-announcements') !== String(attempt)) throw new Error('Each missing lookup must update its persistent status once')
      if (missingLookupRequests !== attempt) throw new Error('Pending Search accepted a duplicate lookup')
    } finally {
      releaseMissingLookup()
      missingLookupGate = null
    }
  }
  await assertNoOverflow('Missing lookup at 320px')
  await page.screenshot({ path: 'output/playwright/request-views-search-missing-320.png' })

  await codeInput.fill(offlineCode)
  await page.keyboard.press('Enter')
  await page.getByRole('alert').getByText('The submission could not be loaded.', { exact: true }).waitFor()
  if (await missHeading.count() || await missingStatus.getAttribute('data-announcements') !== '2') throw new Error('Lookup failure announced a missing submission')
  if (await page.getByText('The submission could not be updated.', { exact: true }).count()) throw new Error('Lookup failure uses update copy')

  const savedRecord = records.get('REQ-SAVED1111111')
  records.set(previousCode, { ...savedRecord, trackingCode: previousCode, title: 'Earlier tracking result' })
  for (const width of [320, 390, 1440]) {
    records.set(nextCode, { ...savedRecord, trackingCode: nextCode, title: 'Current tracking result' })
    await page.setViewportSize({ width, height: 740 })
    await page.goto(origin + '/track')
    for (const code of [previousCode, missingCode, offlineCode]) {
      let releasePreviousLookup
      previousLookupGate = { code, promise: new Promise(resolve => { releasePreviousLookup = resolve }) }
      try {
        await codeInput.fill(code)
        const previousResponse = page.waitForResponse(response => response.request().postDataJSON()?.trackingCode === code)
        await page.keyboard.press('Enter')
        const loading = page.getByRole('status', { name: 'Loading', exact: true })
        await loading.waitFor()
        await codeInput.fill(nextCode.slice(0, -1))
        const scrollBefore = await page.evaluate(() => window.scrollY)
        releasePreviousLookup()
        await previousResponse
        await loading.waitFor({ state: 'hidden' })
        const unexpectedOutcome = page.getByRole('heading', { name: 'Earlier tracking result' }).or(missHeading).or(lookupFailure)
        if (await unexpectedOutcome.count()) throw new Error('An earlier lookup yielded feedback under a different tracking code at ' + width + ' for ' + code)
        if (await page.evaluate(() => window.scrollY) !== scrollBefore) throw new Error('Earlier lookup moved the viewport at ' + width)
        if (!await codeInput.evaluate(element => element === document.activeElement)) throw new Error('Earlier lookup moved focus at ' + width)
        await page.keyboard.type(nextCode.slice(-1))
        if (await codeInput.inputValue() !== nextCode) throw new Error('Typing stopped when the earlier lookup returned at ' + width)
      } finally {
        releasePreviousLookup()
        previousLookupGate = null
      }
    }
    if (width === 390) await page.screenshot({ path: 'output/playwright/request-views-stale-lookup-390.png', animations: 'disabled' })

    await page.keyboard.press('Enter')
    await page.getByRole('heading', { name: 'Current tracking result' }).waitFor()
    await assertFocus('aria-label', 'Submission details')
    const deleteButton = page.getByRole('button', { name: 'Delete submission', exact: true })
    const deleteDialog = page.getByRole('alertdialog', { name: 'Delete this submission?' })
    await deleteButton.press('Enter')
    await deleteDialog.getByRole('button', { name: 'Cancel', exact: true }).press('Enter')
    await deleteDialog.waitFor({ state: 'hidden' })
    if (!await deleteButton.evaluate(element => element === document.activeElement)) throw new Error('Cancelling delete did not restore its button at ' + width)
    await page.keyboard.press('Enter')
    await deleteDialog.getByRole('button', { name: 'Delete submission', exact: true }).press('Enter')
    await page.getByText('The submission has been deleted.', { exact: true }).waitFor()
    await assertFocus('aria-label', 'Tracking code')
    if (width === 390) await page.screenshot({ path: 'output/playwright/request-views-delete-focus-390.png', animations: 'disabled' })
    await page.keyboard.press('Tab')
    if (!await search.evaluate(element => element === document.activeElement)) throw new Error('Tab after deletion lost its position in the tracking form at ' + width)
  }
  if (deletions.length !== 3 || deletions.some(deletion => deletion.trackingCode !== nextCode)) throw new Error('The wrong tracking submission was deleted')

  const homeTitle = 'PE Church Request Portal'
  const homeChoices = [['Make a request', 'New request'], ['Request equipment', 'Request equipment'], ['Book a venue', 'Book a venue'], ['Track a submission', 'Track submission']]
  for (const width of [320, 390, 1440]) {
    await page.setViewportSize({ width, height: 740 })
    await page.goto(origin + '/')
    for (const [option, heading] of homeChoices) {
      await page.getByRole('button', { name: new RegExp('^' + option) }).press('Enter')
      await assertRouteHeading(heading, heading + ' | ' + homeTitle)
      await page.keyboard.press('Tab')
      if (!await page.evaluate(() => Boolean(document.activeElement?.closest('main')))) throw new Error('Tab from ' + heading + ' restarted at global navigation at ' + width)
      await page.goBack()
      await assertRouteHeading(homeTitle, homeTitle)
    }
  }

  if (errors.length || unexpected.length) throw new Error(JSON.stringify({ errors, unexpected }))
  return { searchWidth, passed: ['normal Request submission retains all saved details in tracking', '120-character confirmation title fits at 320–1440px', '481px flow header stacks with readable width', 'tracking result, Edit, Cancel and save focus targets', 'legacy equipment selectable and removable', 'conflict refresh reveals remote Other while preserving explicit clear', 'venue event and zone-correct times', 'venue catalog and availability recover inline without false ready or empty UI', '320px keyboard Search keeps its width, name and focus while pending. Each current-code miss updates the live status without moving focus.', 'lookup fallback describes lookup separately from missing results', 'outdated success, 404 and 503 outcomes preserve continued typing, focus and scroll at 320px, 390px and 1440px', 'the submitted replacement receives focus and keyboard deletion returns focus to search at all three widths', 'the four Home choices set the destination heading focus and title and browser Back restores Home'] }
}
