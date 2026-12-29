async (page) => {
  const origin = new URL(page.url()).origin
  if (!/^http:\/\/127\.0\.0\.1:\d+$/.test(origin)) throw new Error('Use an isolated loopback preview.')
  async function waitForFocus(attribute, value) {
    try {
      await page.waitForFunction(({ attribute, value }) => document.activeElement?.getAttribute(attribute) === value, { attribute, value }, { timeout: 5000 })
    } catch {
      const actual = await page.evaluate(() => ({ tag: document.activeElement?.tagName, id: document.activeElement?.id, label: document.activeElement?.getAttribute('aria-label') }))
      await page.screenshot({ path: 'output/playwright/request-focus-failure.png', fullPage: true })
      throw new Error('Expected focus ' + attribute + '=' + value + ', got ' + JSON.stringify(actual) + ' at ' + page.url())
    }
  }
  async function assertConfirmationFocus() {
    await page.getByRole('heading', { name: 'Submission received', exact: true }).waitFor()
    await page.waitForFunction(() => document.activeElement?.matches('h1') && document.activeElement.textContent === 'Submission received')
    if (await page.title() !== 'Submission received | PE Church Request Portal') throw new Error('The receipt did not set its route title')
    await page.keyboard.press('Tab')
    await waitForFocus('aria-label', 'Copy tracking code')
    await page.keyboard.press('Tab')
    if (!await page.getByRole('button', { name: 'Share tracking details' }).evaluate(button => button === document.activeElement)) {
      throw new Error('The share action is out of the receipt keyboard sequence')
    }
  }

  async function assertReceiptFeedback(trackingCode) {
    const main = page.getByRole('main')
    const status = main.getByRole('status')
    const copy = main.getByRole('button', { name: 'Copy tracking code', exact: true })
    const share = main.getByRole('button', { name: 'Share tracking details', exact: true })
    const manualCopy = status.getByText('Your browser could not copy the tracking code. Select it and copy it manually.', { exact: true })
    const manualShare = status.getByText('Your browser could not share these details. Copy the tracking code manually instead.', { exact: true })
    const copiedCode = status.getByText('Tracking code copied.', { exact: true })
    const copiedDetails = status.getByText('Tracking details copied to clipboard.', { exact: true })
    const sharedDetails = status.getByText('Tracking details shared.', { exact: true })
    const readClipboard = () => page.evaluate(() => navigator.clipboard.readText())

    await page.context().grantPermissions(['clipboard-read', 'clipboard-write'], { origin })
    await status.evaluate(element => {
      let announcements = 0
      new MutationObserver(() => {
        if (element.textContent) element.dataset.announcements = String(++announcements)
      }).observe(element, { childList: true, subtree: true, characterData: true })
    })
    await page.keyboard.press('Shift+Tab')
    await waitForFocus('aria-label', 'Copy tracking code')
    for (const attempt of [1, 2]) {
      await page.keyboard.press('Enter')
      await status.and(page.locator('[data-announcements="' + attempt + '"]')).waitFor()
      await copiedCode.waitFor()
      await waitForFocus('aria-label', 'Copy tracking code')
      if (await readClipboard() !== trackingCode) throw new Error('Copy wrote something other than the exact tracking code')
    }
    await page.screenshot({ path: 'output/playwright/request-receipt-copy-phone.png', fullPage: true })

    await page.evaluate(() => Object.defineProperty(navigator, 'share', { configurable: true, value: undefined }))
    await page.keyboard.press('Tab')
    await page.keyboard.press('Enter')
    await copiedDetails.waitFor()
    const shareText = await readClipboard()
    if (!shareText.includes('\n' + trackingCode + '\n') || !shareText.endsWith(origin + '/track') || page.url().includes(trackingCode)) {
      throw new Error('Clipboard sharing missed the code or exposed it in a URL')
    }
    if (!await share.evaluate(button => button === document.activeElement)) throw new Error('Clipboard sharing moved keyboard focus')
    if (!(await main.ariaSnapshot()).includes('Tracking details copied to clipboard.')) throw new Error('Share fallback feedback is missing from the accessibility tree')
    await page.screenshot({ path: 'output/playwright/request-receipt-share-fallback-phone.png', fullPage: true })

    await page.evaluate(({ trackingCode, origin }) => {
      Object.defineProperty(navigator, 'share', { configurable: true, value: async data => {
        if (data.url !== origin + '/track' || !data.text.includes('\n' + trackingCode + '\n')) throw new Error('Native share payload is wrong')
      } })
    }, { trackingCode, origin })
    await page.keyboard.press('Enter')
    await sharedDetails.waitFor()
    if (await readClipboard() !== shareText || !await share.evaluate(button => button === document.activeElement)) throw new Error('Native sharing wrote to the clipboard or moved focus')

    await page.evaluate(async () => {
      await navigator.clipboard.writeText('Clipboard before cancelling share')
      Object.defineProperty(navigator, 'share', { configurable: true, value: async () => {
        throw new DOMException('Dismissed', 'AbortError')
      } })
    })
    await page.keyboard.press('Enter')
    await sharedDetails.waitFor({ state: 'hidden' })
    if ((await status.textContent()).trim() || await readClipboard() !== 'Clipboard before cancelling share') throw new Error('Cancelling native sharing produced feedback or wrote to the clipboard')

    await page.evaluate(() => {
      Object.defineProperty(navigator, 'share', { configurable: true, value: async () => {
        throw new DOMException('Unavailable', 'NotAllowedError')
      } })
    })
    await page.keyboard.press('Enter')
    await copiedDetails.waitFor()
    if (await readClipboard() !== shareText) throw new Error('Failed native sharing did not copy the tracking details')
    await page.evaluate(() => {
      Object.defineProperty(navigator.clipboard, 'writeText', { configurable: true, value: async () => {
        throw new DOMException('Clipboard unavailable', 'NotAllowedError')
      } })
    })
    await page.keyboard.press('Enter')
    await manualShare.waitFor()
    if (!await share.evaluate(button => button === document.activeElement)) throw new Error('Share failure moved focus')
    await copy.press('Enter')
    await manualCopy.waitFor()
    await waitForFocus('aria-label', 'Copy tracking code')
    await page.screenshot({ path: 'output/playwright/request-receipt-copy-failure-phone.png', fullPage: true })

    const codeText = main.getByText(trackingCode, { exact: true })
    const bounds = await codeText.boundingBox()
    await page.mouse.move(bounds.x + 2, bounds.y + bounds.height / 2)
    await page.mouse.down()
    await page.mouse.move(bounds.x + bounds.width - 2, bounds.y + bounds.height / 2, { steps: 8 })
    await page.mouse.up()
    if (await page.evaluate(() => window.getSelection()?.toString()) !== trackingCode) throw new Error('The exact tracking code could not be selected manually')
    if (!await copy.isEnabled() || !await share.isEnabled()) throw new Error('Receipt actions were disabled after failure')
    await page.context().clearPermissions()
  }

  // Fixture replacement targets this tab as well as the cross-tab recovery copy.
  async function seedSubmissionDraft(draft) {
    await page.evaluate(({ kind, step, data, submissionId, canReplay }) => {
      const key = 'moc-request-public-draft-' + kind + '-v2'
      const raw = JSON.stringify({ step, data, submissionId, canReplay })
      localStorage.setItem(key, raw)
      sessionStorage.setItem(key, raw)
    }, draft)
  }
  const title = 'Sunday service recap'
  const receipt = {
    id: '00000000-0000-4000-8000-000000000003',
    trackingCode: 'REQ-A1B2C3D4E5F6',
    title,
    detailsChanged: false,
  }
  const attempts = []
  const bookingAttempts = { submitBooking: [], submitVenueBooking: [] }
  const trackingPatches = []
  const revisions = new Map()
  const failedRefresh = new Set()
  let longCatalogLabels = false
  const trackedBase = { id: receipt.id, title: 'Original tracked title', createdAt: '2026-11-18T12:00:00Z', updatedAt: '2026-11-18T12:00:00Z' }
  const tracked = [
    { ...trackedBase, trackingCode: 'REQ-111111111111', type: 'request', status: 'not_started', category: 'video', categoryName: 'Video production', requestedBy: 'Original requester', dueDate: '2099-11-30T14:00:00Z', who: 'Team', what: 'Record', whenText: 'Sunday', whereText: 'Hall', why: 'Archive', how: 'Cameras', flow: null },
    { ...trackedBase, trackingCode: 'BKG-111111111111', type: 'booking', status: 'booked', bookedBy: 'Original requester', checkedOutAt: '2099-11-30T14:00:00Z', expectedReturnAt: '2099-11-30T15:00:00Z', returnedAt: null, requestedEquipment: ['Camera'], otherEquipment: '', items: [] },
    { ...trackedBase, trackingCode: 'VEN-111111111111', type: 'venue_booking', status: 'booked', requestedBy: 'Original requester', venueId: receipt.id, venueName: 'Main hall', venueDescription: null, eventId: receipt.id, eventName: 'Public booking', eventOther: null, timeZone: 'UTC', startsAt: '2099-11-30T14:00:00Z', endsAt: '2099-11-30T15:00:00Z', slotStarts: ['2099-11-30T14:00:00Z'], recurrence: null, occurrences: [] },
  ]
  const unexpected = []
  const pageErrors = []
  let releaseResponse
  const delayedResponse = new Promise(resolve => { releaseResponse = resolve })
  let releaseTrackingSave
  const delayedTrackingSave = new Promise(resolve => { releaseTrackingSave = resolve })
  page.on('pageerror', error => pageErrors.push(error.message))

  await page.route('**/api/**', async route => {
    const request = route.request()
    const path = new URL(request.url()).pathname
    const body = ['POST', 'PATCH', 'DELETE'].includes(request.method()) ? request.postDataJSON() : null
    if (path === '/api/public/submissions') {
      const initial = tracked.find(item => item.trackingCode === body?.trackingCode)
      if (!initial) throw new Error('Unknown tracking fixture')
      const latest = { ...initial, title: 'Latest saved title', requestedBy: 'Latest requester', bookedBy: 'Latest requester', updatedAt: '2026-11-18T13:00:00.123456Z' }
      const revision = revisions.get(initial.trackingCode) ?? 0
      if (request.method() === 'POST') {
        if (revision && !failedRefresh.has(initial.trackingCode)) {
          failedRefresh.add(initial.trackingCode)
          return route.fulfill({ status: 503, json: { error: 'Fixture offline' } })
        }
        return route.fulfill({ json: { submission: revision ? latest : initial } })
      }
      if (request.method() === 'PATCH') {
        trackingPatches.push(body)
        if (!revision) {
          if (initial.type === 'request') await delayedTrackingSave
          revisions.set(initial.trackingCode, 1)
          return route.fulfill({ status: 409, json: { error: 'This submission changed elsewhere. Refresh it and try again.', code: 'stale' } })
        }
        if (body.updatedAt !== latest.updatedAt) throw new Error('The editor resubmitted an obsolete tracking version')
        return route.fulfill({ json: { submission: { ...latest, ...body.data, updatedAt: '2026-11-18T14:00:00Z' } } })
      }
    }
    if (path === '/api/platform/publicSubmissions' && body?.operation === 'listRequestCategories') {
      return route.fulfill({ json: [{ value: 'video', label: 'Video production' }] })
    }
    if (path === '/api/platform/publicSubmissions' && body?.operation === 'submitRequest') {
      attempts.push(body.input)
      if (attempts.length === 1) {
        return route.fulfill({ status: 503, json: { error: { code: 'unavailable', message: 'Try your submission again.' } } })
      }
      if (attempts.length === 2) await delayedResponse
      return route.fulfill({ json: receipt })
    }
    if (path === '/api/platform/publicSubmissions' && Object.hasOwn(bookingAttempts, body?.operation ?? '')) {
      const entries = bookingAttempts[body.operation]
      entries.push(body.input)
      if (entries.length === 1) {
        return route.fulfill({ status: 503, json: { error: { code: 'unavailable', message: 'Try again.' } } })
      }
      return route.fulfill({ json: {
        ...receipt, bookingId: receipt.id, title: 'Public booking',
        startsAt: '2099-11-30T14:00:00Z', endsAt: '2099-11-30T15:00:00Z',
      } })
    }
    if (path === '/api/platform/publicSubmissions' && body?.operation === 'listEquipmentKits') return route.fulfill({ json: [] })
    if (path === '/api/platform/publicSubmissions' && body?.operation === 'getVenueCatalog') {
      return route.fulfill({ json: { venues: [{ id: receipt.id, name: longCatalogLabels ? 'V'.repeat(120) : 'Main hall', description: null }], timeZone: 'UTC' } })
    }
    if (path === '/api/platform/publicSubmissions' && body?.operation === 'listVenueEvents') {
      return route.fulfill({ json: [{ id: receipt.id, name: 'Public booking', description: null }] })
    }
    if (path === '/api/platform/publicSubmissions' && body?.operation === 'getVenueAvailability') {
      return route.fulfill({ json: [{
        venueId: receipt.id, venueName: 'Main hall', slotStart: '2099-11-30T14:00:00Z',
        slotEnd: '2099-11-30T15:00:00Z', available: true, timeZone: 'UTC',
      }] })
    }
    if (path.startsWith('/api/notify/')) return route.fulfill({ json: { ok: true } })
    unexpected.push(path)
    return route.fulfill({ status: 404, json: { error: 'Fixture missing' } })
  })

  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto(origin + '/request')
  const titleField = page.getByRole('textbox', { name: 'Title', exact: true })
  const next = page.getByRole('button', { name: 'Next', exact: true })
  const submit = page.getByRole('button', { name: 'Submit', exact: true })
  await next.press('Enter')
  await waitForFocus('id', 'title')
  await titleField.fill(title)
  await page.getByRole('textbox', { name: 'Requested by', exact: true }).fill('Media team')
  await page.locator('#due-date-date').fill('2099-11-30')
  await page.locator('#due-date-time').fill('14:00')
  await next.press('Enter')
  await waitForFocus('id', 'who')
  await page.keyboard.press('Tab')
  await waitForFocus('id', 'what')
  for (const field of ['Who', 'What', 'When', 'Where', 'Why', 'How']) {
    await page.getByRole('textbox', { name: field, exact: true }).fill('Test ' + field)
  }
  await next.press('Enter')
  await waitForFocus('id', 'flow')
  await page.getByRole('textbox', { name: 'Flow of events' }).fill('Set up, record, and archive')
  await next.press('Enter')
  await waitForFocus('aria-label', 'Review request')
  await submit.click()
  await page.getByRole('alert').filter({ hasText: /Couldn't send (request|booking)/ }).waitFor()
  if (!(await page.getByText(title, { exact: true }).isVisible())) throw new Error('Submission error discarded the review')
  if (await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)) {
    throw new Error('Request review overflows horizontally on a phone')
  }
  await submit.scrollIntoViewIfNeeded()
  await page.screenshot({ path: 'output/playwright/request-review-error-phone.png' })

  const retry = page.waitForRequest(request => request.method() === 'POST'
    && request.postDataJSON()?.operation === 'submitRequest')
  await submit.click({ timeout: 5000 })
  await retry
  await page.getByRole('button', { name: 'Go to home page' }).click()
  const home = page.getByRole('heading', { name: 'PE Church Request Portal' })
  await home.waitFor()
  const response = page.waitForResponse(response => response.request().postDataJSON()?.operation === 'submitRequest')
  releaseResponse()
  await response
  await page.getByRole('button', { name: 'Continue', exact: true }).click()
  await submit.press('Enter')
  await assertConfirmationFocus()
  await page.getByText(receipt.trackingCode, { exact: true }).waitFor()
  await page.screenshot({ path: 'output/playwright/request-confirmation-phone.png' })
  await assertReceiptFeedback(receipt.trackingCode)
  await page.getByRole('button', { name: 'Back to home', exact: true }).click()
  await home.waitFor()
  if (await page.title() !== 'PE Church Request Portal') throw new Error('The receipt title leaked into the home route')

  const requestCopies = await page.evaluate(() => {
    const key = 'moc-request-public-draft-request-v2'
    return [localStorage.getItem(key), sessionStorage.getItem(key)]
  })
  if (requestCopies.some(Boolean)) throw new Error('The accepted request still appears as a saved draft')

  const key = attempts[0]?.submissionId
  if (!/^[a-f0-9-]{36}$/i.test(key ?? '') || attempts.length !== 3
    || attempts.some(attempt => attempt.submissionId !== key || attempt.data.title !== title)) {
    throw new Error('Retrying or resuming a Request changed its submission identity or content')
  }

  const oldDrafts = [
    {
      kind: 'booking', operation: 'submitBooking', step: 3,
      data: {
        title: 'Public booking', equipmentIds: [], requestedEquipment: ['Camera'], otherEquipment: 'Tripod',
        bookedBy: 'Media team', checkedOutAt: '2099-11-30T14:00', expectedReturnAt: '2099-11-30T15:00',
      },
    },
    {
      kind: 'venue', operation: 'submitVenueBooking', step: 2,
      data: {
        requestedBy: 'Media team', venueId: receipt.id, eventId: receipt.id, eventOther: '',
        bookingDate: '2099-11-30', slotStarts: ['2099-11-30T14:00:00Z'], recurrence: null,
      },
    },
  ]
  for (const { kind, operation, step, data } of oldDrafts) {
    await seedSubmissionDraft({ kind, step, data })
    await page.goto(origin + '/' + kind)
    await submit.click()
    await page.getByRole('alert').filter({ hasText: /Couldn't send (request|booking)/ }).waitFor()
    await submit.click({ timeout: 5000 })
    await assertConfirmationFocus()
    const entries = bookingAttempts[operation]
    if (entries.length !== 2 || !entries[0].submissionId || entries[0].submissionId !== entries[1].submissionId) {
      throw new Error('A public ' + kind + ' retry changed the submission identity')
    }
  }
  for (const [index, item] of tracked.entries()) {
    const otherCode = tracked[(index + 1) % tracked.length].trackingCode
    const desktop = item.type === 'booking'
    await page.setViewportSize(desktop ? { width: 1440, height: 900 } : { width: 390, height: 844 })
    await page.goto(origin + '/')
    await page.getByRole('button', { name: /Track a submission/ }).click()
    const trackingCode = page.getByRole('textbox', { name: 'Tracking code' })
    const search = page.getByRole('button', { name: 'Search', exact: true })
    const back = page.getByRole('button', { name: 'Back', exact: true })
    const headerClose = page.getByRole('button', { name: 'Go to home page' })
    const headerLogo = page.getByRole('button', { name: 'PE Church', exact: true })
    const unsaved = page.getByRole('dialog', { name: 'Unsaved changes' })
    const cancel = unsaved.getByRole('button', { name: 'Cancel', exact: true })
    const discard = unsaved.getByRole('button', { name: 'Discard', exact: true })
    const saveToLeave = unsaved.getByRole('button', { name: 'Save changes', exact: true })
    const patchCount = trackingPatches.length
    await trackingCode.fill(item.trackingCode)
    await search.click()
    await page.getByRole('button', { name: 'Edit details', exact: true }).click()
    const unloadWarns = () => page.evaluate(() => !window.dispatchEvent(new Event('beforeunload', { cancelable: true })))
    if (await unloadWarns()) throw new Error('An untouched editor warned before unloading')
    const fieldName = item.type === 'venue_booking' ? 'Requested by' : 'Title'
    const field = page.getByRole('textbox', { name: fieldName, exact: true })
    const initialValue = await field.inputValue()
    const typed = 'My retained ' + item.type + ' edit'
    await field.fill(typed)
    if (!await unloadWarns()) throw new Error('A changed editor omitted beforeunload protection')
    await field.fill(initialValue)
    if (await unloadWarns()) throw new Error('Restoring the original value left the unload warning active')
    await field.fill(typed)
    await trackingCode.fill(otherCode)
    if (await field.inputValue() !== typed) throw new Error('Typing a different tracking code closed the editor')
    await search.click()
    await cancel.click()
    if (await field.inputValue() !== typed) throw new Error('Cancelling a tracking search lost the current edit')
    await trackingCode.fill(item.trackingCode)
    await page.evaluate(() => history.back())
    await cancel.press('Enter')
    await unsaved.waitFor({ state: 'hidden' })
    if (await field.inputValue() !== typed || new URL(page.url()).pathname !== '/track') throw new Error('Cancelling browser Back lost the edit or history location')
    await headerClose.click()
    await cancel.click()
    await unsaved.waitFor({ state: 'hidden' })
    await headerLogo.press('Enter')
    await unsaved.waitFor()
    if (item.type !== 'venue_booking') await page.screenshot({ path: 'output/playwright/tracking-exit-' + (desktop ? 'desktop' : 'phone') + '.png' })
    await page.keyboard.press('Escape')
    await unsaved.waitFor({ state: 'hidden' })
    if (await field.inputValue() !== typed || trackingPatches.length !== patchCount) throw new Error('Cancelling a header exit lost the draft or attempted a write')
    if (desktop) await page.setViewportSize({ width: 390, height: 844 })
    const save = page.getByRole('group', { name: 'Edit submission details', exact: true }).getByRole('button', { name: 'Save changes', exact: true })
    await back.press('Enter')
    await saveToLeave.click()
    if (item.type === 'request') {
      const saving = unsaved.getByRole('button', { name: 'Saving…', exact: true })
      await saving.waitFor()
      if (!await saving.isDisabled() || !await discard.isDisabled()) throw new Error('A pending exit save allowed a duplicate save or discard')
      await page.keyboard.press('Escape')
      if (!await unsaved.isVisible() || new URL(page.url()).pathname !== '/track') throw new Error('The editor left while its save was pending')
      releaseTrackingSave()
    }
    await unsaved.waitFor({ state: 'hidden' })
    const refresh = page.getByRole('button', { name: 'Load latest details', exact: true })
    await refresh.waitFor()
    if (await field.inputValue() !== typed) throw new Error('The failed exit save lost the draft')
    if (await save.isEnabled()) throw new Error('A stale editor allowed another save before refresh')
    await refresh.click()
    await page.getByText("Couldn't load the latest details. Your edits are kept. Check your connection and try again.", { exact: true }).waitFor()
    if (await field.inputValue() !== typed) throw new Error('Failed tracking refresh discarded edits')
    await refresh.click()
    const comparison = page.getByRole('region', { name: 'Resolve conflicting edits', exact: true })
    const fieldLabel = item.type === 'venue_booking' ? 'Requested by' : 'Title'
    const savedValue = item.type === 'venue_booking' ? 'Latest requester' : 'Latest saved title'
    await comparison.getByText(savedValue, { exact: true }).waitFor()
    await comparison.getByText(typed, { exact: true }).waitFor()
    if (await page.getByText('Some fields changed while you were editing', { exact: true }).count() !== 1
      || await page.getByText('Review your changes', { exact: true }).count()) {
      throw new Error('An overlapping change displayed duplicate recovery notices')
    }
    if (await field.inputValue() !== typed || !await save.isDisabled() || trackingPatches.length !== patchCount + 1) {
      throw new Error('Tracking refresh dropped an edit or allowed saving before choosing a value')
    }
    if (item.type === 'request' && await page.getByRole('textbox', { name: 'Requested by', exact: true }).inputValue() !== 'Latest requester') {
      throw new Error('Tracking refresh failed to load an untouched field')
    }
    await save.scrollIntoViewIfNeeded()
    await page.screenshot({ path: 'output/playwright/tracking-conflict-' + item.type + '-phone.png' })
    if (await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)) throw new Error('Tracking recovery overflows the phone viewport')
    if (item.type === 'booking') {
      await comparison.getByRole('button', { name: 'Use latest for Title' }).press('Enter')
      const cancelEdit = page.getByRole('group', { name: 'Edit submission details', exact: true }).getByRole('button', { name: 'Cancel', exact: true })
      await page.waitForFunction(element => document.activeElement === element, await cancelEdit.elementHandle())
      if (await field.inputValue() !== savedValue) throw new Error('Choosing the latest value kept the local title')
      await page.getByRole('textbox', { name: 'Requested by', exact: true }).fill('Local booking requester')
    } else {
      await comparison.getByRole('button', { name: 'Keep mine for ' + fieldLabel }).press('Enter')
      await page.waitForFunction(element => document.activeElement === element, await save.elementHandle())
    }
    if (item.type === 'request') {
      await page.evaluate(() => history.back())
      await saveToLeave.press('Enter')
      await home.waitFor()
    } else {
      await save.click()
      await page.getByRole('button', { name: 'Edit details', exact: true }).click()
      await field.fill('Discard this change')
      await trackingCode.fill(otherCode)
      await search.click()
      await discard.click()
      await page.getByText(otherCode, { exact: true }).waitFor()
      await page.getByRole('button', { name: 'Edit details', exact: true }).click()
      if (item.type === 'booking') {
        await headerClose.click()
        await home.waitFor()
      } else {
        await page.getByRole('textbox', { name: 'Title', exact: true }).fill('Discard this route change')
        await headerLogo.click()
        await page.waitForFunction(dialog => dialog.contains(document.activeElement), await unsaved.elementHandle())
        await discard.press('Enter')
        await home.waitFor()
      }
    }
    const last = trackingPatches[trackingPatches.length - 1]
    const key = item.type === 'venue_booking' ? 'requestedBy' : 'title'
    const expected = item.type === 'booking' ? 'Latest saved title' : typed
    if (trackingPatches.length !== patchCount + 2 || last.data[key] !== expected || last.updatedAt !== '2026-11-18T13:00:00.123456Z') throw new Error('Tracking recovery saved an obsolete version, dropped the chosen value, or submitted a discarded edit')
    if (item.type === 'booking' && last.data.bookedBy !== 'Local booking requester') throw new Error('Choosing the latest title dropped an independent booking edit')
  }
  longCatalogLabels = true
  const reviewDrafts = [
    { kind: 'request', step: 4, label: 'Review request', data: {
      title: 'T'.repeat(120), requestedBy: 'R'.repeat(200), dueDate: '2099-11-30T14:00',
      category: 'video', who: 'W'.repeat(200), what: 'Media', whenText: 'Sunday', whereText: 'Hall',
      why: 'Archive', how: 'Cameras', flow: 'https://example.test/' + 'a'.repeat(1400),
    } },
    { kind: 'booking', step: 3, label: 'Review equipment request', data: {
      ...oldDrafts[0].data, title: 'T'.repeat(120), bookedBy: 'R'.repeat(200),
      requestedEquipment: ['Equipment-' + 'E'.repeat(110)], otherEquipment: 'Cables-' + 'C'.repeat(990),
    } },
    { kind: 'venue', step: 2, label: 'Review venue booking', data: {
      ...oldDrafts[1].data, requestedBy: 'R'.repeat(200), eventId: 'other', eventOther: 'E'.repeat(120),
    } },
  ]
  for (const draft of reviewDrafts) {
    await seedSubmissionDraft(draft)
    await page.goto(origin + '/' + draft.kind)
    await submit.waitFor()
    for (const width of [390, 320]) {
      await page.setViewportSize({ width, height: 844 })
      const region = page.getByRole('group', { name: draft.label, exact: true })
      const overflow = await region.evaluate(el => el.scrollWidth > el.clientWidth || document.documentElement.scrollWidth > innerWidth)
      if (overflow) throw new Error(draft.kind + ' review overflows with valid unbroken text at ' + width)
    }
    await page.screenshot({ path: 'output/playwright/' + draft.kind + '-review-long-content-phone.png', fullPage: true })
    await page.getByRole('button', { name: 'Back', exact: true }).click()
    if (draft.kind === 'request') {
      await waitForFocus('id', 'flow')
      await next.press('Enter')
    } else if (draft.kind === 'booking') {
      await waitForFocus('id', 'booking-equipment')
      await page.keyboard.press('Tab')
      const focusedStepper = await page.evaluate(() => /^(Increase|Decrease) /.test(document.activeElement?.getAttribute('aria-label') ?? ''))
      if (!focusedStepper) throw new Error('Equipment step keyboard navigation skipped the choices')
      await page.getByRole('button', { name: 'Back', exact: true }).click()
      await waitForFocus('id', 'title')
      await next.click()
      await waitForFocus('id', 'booking-equipment')
      await next.press('Enter')
    } else {
      await waitForFocus('id', 'requested-by')
      await page.keyboard.press('Tab')
      await waitForFocus('id', 'venue')
      await next.click()
    }
    await waitForFocus('aria-label', draft.label)
  }

  const requested = { ...tracked[1], trackingCode: 'BKG-222222222222', requestedEquipment: ['Projector'], otherEquipment: 'HDMI-' + 'H'.repeat(990),
    title: 'B'.repeat(120), items: [{ id: 'legacy-item', equipmentId: receipt.id, equipmentName: 'Sony-' + 'S'.repeat(115), equipmentCategory: 'camera' }] }
  const legacy = { ...requested, trackingCode: 'BKG-333333333333', requestedEquipment: undefined, otherEquipment: undefined }
  tracked.push(requested, legacy)
  for (const record of [requested, legacy]) {
    await page.goto(origin + '/track')
    await page.getByRole('textbox', { name: 'Tracking code' }).fill(record.trackingCode)
    await page.getByRole('button', { name: 'Search', exact: true }).click()
    await page.getByText('Allocated equipment (1)', { exact: true }).waitFor()
    if (record === requested) {
      await page.getByText('Requested equipment', { exact: true }).waitFor()
      await page.getByText('Projector', { exact: true }).waitFor()
      await page.getByText(record.otherEquipment, { exact: true }).waitFor()
    }
    for (const width of [390, 320]) {
      await page.setViewportSize({ width, height: 844 })
      if (await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)) throw new Error('Tracking equipment summary overflows at ' + width)
    }
    await page.screenshot({ path: 'output/playwright/tracking-equipment-' + (record === requested ? 'requested-and-allocated' : 'legacy') + '-phone.png', fullPage: true })
  }

  const oldAttemptId = '00000000-0000-4000-8000-000000000006'
  await seedSubmissionDraft({ kind: 'booking', step: 3, submissionId: oldAttemptId, canReplay: false,
    data: { ...oldDrafts[0].data, checkedOutAt: '2020-11-30T14:00' },
  })
  await page.goto(origin + '/booking')
  const beforePastSubmit = bookingAttempts.submitBooking.length
  await submit.click()
  await page.getByText('Choose a date and time in the future.', { exact: true }).first().waitFor()
  await waitForFocus('id', 'checkout-date')
  if (bookingAttempts.submitBooking.length !== beforePastSubmit) throw new Error('An invalid past checkout reached the API')
  const retainedId = await page.evaluate(() => JSON.parse(localStorage.getItem('moc-request-public-draft-booking-v2')).submissionId)
  if (retainedId !== oldAttemptId) throw new Error('Correcting a resumed booking discarded its submission identity')
  if (pageErrors.length || unexpected.length) throw new Error(JSON.stringify({ pageErrors, unexpected }))
  return { passed: ['first invalid field receives focus', '390px error reflow and touch retry', 'request identity survives retry and reopening', 'confirmation announces arrival through title and heading focus', 'keyboard copy and share announce the actual outcome, keep focus and offer manual recovery', 'equipment and venue retries preserve identity', 'request, equipment and venue tracking conflicts compare both values and use the chosen edit with the latest revision', 'switching tracking codes and leaving from Back, header, or browser history all guard dirty edits', 'beforeunload is active only for dirty edits', 'step transitions focus new fields and review regions', '320px and 390px reviews and tracking wrap long user content', 'tracking includes requested and allocated equipment', 'resumed past checkout returns to its field without sending or changing identity'] }
}
