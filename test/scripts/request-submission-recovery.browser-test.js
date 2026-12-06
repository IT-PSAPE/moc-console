async (page) => {
  const origin = new URL(page.url()).origin
  if (!/^http:\/\/127\.0\.0\.1:\d+$/.test(origin)) throw new Error('Use an isolated loopback request app.')
  await page.unrouteAll({ behavior: 'ignoreErrors' })
  const context = await page.context().browser().newContext({ timezoneId: 'UTC', viewport: { width: 390, height: 844 }, serviceWorkers: 'block' })
  await context.route('**/*', route => new URL(route.request().url()).origin === origin ? route.continue() : route.abort())
  const target = await context.newPage()
  const navigation = { waitUntil: 'domcontentloaded' }
  const beforeCheckout = new Date('2027-04-01T09:00:00Z')
  const afterCheckout = new Date('2027-04-02T11:00:00Z')
  const requestData = {
    title: 'Request with an uncertain reply', requestedBy: 'Requester', category: 'video', dueDate: '2027-04-05T11:00',
    who: 'Team', what: 'Record', whenText: 'Sunday', whereText: 'Hall', why: 'Archive', how: 'Camera', flow: '',
  }
  const bookingData = {
    title: 'Booking with an uncertain reply', bookedBy: 'Requester', requestedEquipment: ['Microphone'], otherEquipment: '',
    checkedOutAt: '2027-04-02T10:00', expectedReturnAt: '2027-04-02T12:00',
  }
  const receipts = new Map()
  const submissions = []
  const failures = []
  let catalog = 'active'
  let loseReply = false
  let acceptWrite = false
  let now = beforeCheckout
  target.on('pageerror', error => failures.push(error.message))

  function replyError(route, status, code) {
    return route.fulfill({ status, json: { error: { code, message: 'Fixture rejected the operation.' } } })
  }
  async function fulfillApi(route) {
    if (new URL(route.request().url()).pathname.startsWith('/api/notify/')) return route.fulfill({ json: { ok: true } })
    const { operation, input } = route.request().postDataJSON()
    if (operation === 'listRequestCategories') {
      if (catalog === 'offline') return replyError(route, 503, 'unavailable')
      const categories = catalog === 'active' ? [{ value: 'video', label: 'Video production' }]
        : catalog === 'retired' ? [{ value: 'audio', label: 'Audio production' }] : []
      return route.fulfill({ json: categories })
    }
    if (operation === 'listEquipmentKits') return route.fulfill({ json: [] })
    if (operation !== 'submitRequest' && operation !== 'submitBooking') throw new Error('Unexpected API operation ' + operation)
    const { submissionId, data } = input
    submissions.push(input)
    const previous = receipts.get(submissionId)
    if (previous) return route.fulfill({ json: previous })
    const shouldLoseReply = loseReply
    loseReply = false
    if (shouldLoseReply && !acceptWrite) return replyError(route, 503, 'unavailable')
    const isBooking = operation === 'submitBooking'
    const invalid = isBooking ? Date.parse(data.checkedOutAt) <= now.getTime()
      : data.category !== ({ active: 'video', retired: 'audio' })[catalog]
    if (invalid) return replyError(route, 400, 'invalid_input')
    const prefix = isBooking ? 'BKG' : 'REQ'
    const trackingCode = `${prefix}-${String(receipts.size + 1).padStart(12, '0')}`
    const receipt = { [isBooking ? 'bookingId' : 'id']: submissionId, title: data.title, trackingCode }
    receipts.set(submissionId, receipt)
    return shouldLoseReply ? replyError(route, 503, 'unavailable') : route.fulfill({ json: receipt })
  }
  await context.route('**/api/**', fulfillApi)

  const submit = target.getByRole('button', { name: 'Submit', exact: true })
  const next = target.getByRole('button', { name: 'Next', exact: true })
  const reviewKinds = { request: { step: 4, data: requestData }, booking: { step: 3, data: bookingData } }
  async function openReview(kind) {
    await target.goto(origin, navigation)
    await target.evaluate(({ kind, draft }) => {
      localStorage.clear()
      sessionStorage.clear()
      localStorage.setItem(`moc-request-public-draft-${kind}-v2`, JSON.stringify({ ...draft, canReplay: false }))
    }, { kind, draft: reviewKinds[kind] })
    await target.goto(origin + '/' + kind, navigation)
    await submit.waitFor()
  }
  async function setNow(value) {
    now = value
    await target.clock.setFixedTime(value)
  }
  async function loseSubmissionReply(write) {
    loseReply = true
    acceptWrite = write
    await submit.click()
    await target.getByText('Submission failed', { exact: true }).waitFor()
    return submissions.at(-1)
  }
  async function recoverReceipt(original, kind) {
    await submit.click()
    await target.getByRole('heading', { name: 'Submission received' }).waitFor()
    await target.getByText(receipts.get(original.submissionId).trackingCode, { exact: true }).first().waitFor()
    if (JSON.stringify(submissions.at(-1)) !== JSON.stringify(original)) throw new Error('Replay changed the submission key or details')
    const remainingDraft = await target.evaluate(kind => {
      const key = `moc-request-public-draft-${kind}-v2`
      return localStorage.getItem(key) ?? sessionStorage.getItem(key)
    }, kind)
    if (remainingDraft) throw new Error('Confirmed replay left an accepted draft behind')
  }

  async function checkRevisedDrafts(width) {
    const recoveryContext = await page.context().browser().newContext({ timezoneId: 'UTC', viewport: { width, height: 844 }, serviceWorkers: 'block' })
    const recoveryPage = await recoveryContext.newPage()
    recoveryPage.setDefaultTimeout(12_000)
    const venueId = '00000000-0000-4000-8000-000000000003'
    const eventId = '00000000-0000-4000-8000-000000000004'
    const start = '2027-04-03T10:00:00.000Z'
    const end = '2027-04-03T10:30:00.000Z'
    const earlier = 'Earlier submitted details'
    const revised = 'Newer revised details'
    const venueData = { requestedBy: earlier, venueId, eventId, eventOther: '', bookingDate: '2027-04-03', slotStarts: [start], recurrence: null }
    const cases = [
      { kind: 'request', operation: 'submitRequest', prefix: 'REQ', step: 4, field: 'title', label: 'Title', data: { ...requestData, title: earlier }, action: 'Review request draft', tracking: { type: 'request', status: 'completed', categoryName: 'Video production' } },
      { kind: 'booking', operation: 'submitBooking', prefix: 'BKG', step: 3, field: 'title', label: 'Title', data: { ...bookingData, title: earlier }, action: 'Review equipment request draft', tracking: { type: 'booking', status: 'checked_out', returnedAt: null, items: [] } },
      { kind: 'venue', operation: 'submitVenueBooking', prefix: 'VEN', step: 2, field: 'requestedBy', label: 'Requested by', data: venueData, action: 'Review venue booking draft', tracking: { type: 'venue_booking', status: 'rejected', eventName: 'Choir rehearsal', venueName: 'Hall', timeZone: 'UTC', occurrences: [] } },
    ]
    const posted = []
    const accepted = new Map()
    const lookups = []
    recoveryPage.on('pageerror', error => failures.push(error.message))

    await recoveryContext.route('**/*', route => new URL(route.request().url()).origin === origin ? route.continue() : route.abort())
    await recoveryContext.route('**/api/**', async route => {
      const pathname = new URL(route.request().url()).pathname
      if (pathname.startsWith('/api/notify/')) return route.fulfill({ json: { ok: true } })
      const body = route.request().postDataJSON()
      if (pathname === '/api/public/submissions' && route.request().method() === 'POST') {
        lookups.push(body.trackingCode)
        const entry = [...accepted.values()].find(({ receipt }) => receipt.trackingCode === body.trackingCode)
        return route.fulfill({ json: { submission: entry?.tracking ?? null } })
      }

      const { operation, input } = body
      if (operation === 'listRequestCategories') return route.fulfill({ json: [{ value: 'video', label: 'Video production' }] })
      if (operation === 'getVenueCatalog') return route.fulfill({ json: { venues: [{ id: venueId, name: 'Hall', description: null }], timeZone: 'UTC' } })
      if (operation === 'listEquipmentKits') return route.fulfill({ json: [] })
      if (operation === 'listVenueEvents') return route.fulfill({ json: [{ id: eventId, name: 'Choir rehearsal', description: null }] })
      if (operation === 'getVenueAvailability') return route.fulfill({ json: [{ venueId, venueName: 'Hall', slotStart: start, slotEnd: end, timeZone: 'UTC', available: true }] })

      const variant = cases.find(candidate => candidate.operation === operation)
      if (!variant) throw new Error(`Unexpected operation ${operation}`)
      const { data, submissionId } = input
      posted.push({ ...input, operation })
      const original = accepted.get(submissionId)
      if (original) return route.fulfill({ json: { ...original.receipt, detailsChanged: data[variant.field] !== original.tracking[variant.field] } })

      const title = data.title ?? 'Choir rehearsal'
      const trackingCode = `${variant.prefix}-${String(accepted.size + 1).padStart(12, '0')}`
      const times = variant.kind === 'venue' ? { startsAt: start, endsAt: end } : {}
      const receipt = { [variant.kind === 'booking' ? 'bookingId' : 'id']: submissionId, title, trackingCode, ...times }
      const tracking = { ...data, ...times, ...variant.tracking, id: submissionId, title, trackingCode, createdAt: start, updatedAt: start }
      accepted.set(submissionId, { receipt, tracking })
      return data[variant.field] === earlier ? replyError(route, 503, 'unavailable') : route.fulfill({ json: receipt })
    })

    const submit = recoveryPage.getByRole('button', { name: 'Submit', exact: true })
    const confirmation = recoveryPage.getByRole('heading', { name: 'Submission received' })
    const recovered = recoveryPage.getByText('Your earlier submission was received', { exact: true })
    const home = recoveryPage.getByRole('button', { name: 'Back to home', exact: true })
    const view = recoveryPage.getByRole('button', { name: 'View submitted record', exact: true })
    const restart = recoveryPage.getByRole('button', { name: 'Start another with these changes', exact: true })

    try {
      await recoveryPage.clock.setFixedTime(beforeCheckout)
      for (const variant of cases) {
        const key = `moc-request-public-draft-${variant.kind}-v2`
        const formRoute = `${origin}/${variant.kind}`
        const before = posted.length
        const beforeLookup = lookups.length
        await recoveryPage.goto(origin, navigation)
        await recoveryPage.evaluate(({ key, step, data }) => {
          localStorage.setItem(key, JSON.stringify({ step, data, canReplay: false }))
        }, { key, step: variant.step, data: variant.data })
        await recoveryPage.goto(formRoute, navigation)
        await submit.click()
        await recoveryPage.getByText('Submission failed', { exact: true }).waitFor()
        const original = posted.at(-1)

        for (let step = 1; step < variant.step; step++) await recoveryPage.getByRole('button', { name: 'Back', exact: true }).click()
        await recoveryPage.getByRole('textbox', { name: variant.label, exact: true }).fill(revised)
        for (let step = 1; step < variant.step; step++) await recoveryPage.getByRole('button', { name: 'Next', exact: true }).click()
        await submit.click()
        await recovered.waitFor()
        if (posted.length !== before + 2 || posted.at(-1).submissionId !== original.submissionId || posted.at(-1).data[variant.field] !== revised) throw new Error('Uncertain replay changed identity or lost revised details')

        await view.click()
        const { receipt } = accepted.get(original.submissionId)
        const submittedRecord = recoveryPage.getByRole('group', { name: 'Submission details', exact: true })
        await submittedRecord.getByRole('heading', { name: receipt.title, exact: true }).waitFor()
        if (lookups.length !== beforeLookup + 1 || lookups.at(-1) !== receipt.trackingCode || new URL(recoveryPage.url()).search) throw new Error('View submitted record did not use the settled receipt')
        if (await submittedRecord.getByRole('button', { name: /^(Edit details|Delete submission)$/ }).count()) throw new Error('Direct tracking exposed changes on a locked record')
        await recoveryPage.goBack(navigation)
        await recovered.waitFor()

        await home.click()
        await recoveryPage.getByRole('button', { name: /^Review earlier submission$/ }).click()
        await recovered.waitFor()
        await home.click()
        await recoveryPage.getByRole('button', { name: new RegExp(`^${variant.action}`) }).click()
        await recovered.waitFor()
        await recoveryPage.goto(formRoute, navigation)
        await recovered.waitFor()
        if (posted.length !== before + 2 || await submit.count()) throw new Error('Reopening a confirmed mismatch retried the consumed key')

        await restart.click()
        await submit.waitFor()
        await recoveryPage.getByText(revised, { exact: true }).first().waitFor()
        if (posted.length !== before + 2) throw new Error('Start another submitted without an explicit Submit')
        await submit.click()
        await confirmation.waitFor()
        if (await recovered.count() || await view.count() || await restart.count()) throw new Error('A clean receipt showed mismatch controls')
        if (posted.length !== before + 3 || posted.at(-1).submissionId === original.submissionId || JSON.stringify(posted.at(-1).data) !== JSON.stringify(posted.at(-2).data)) throw new Error('Explicit Submit did not send the saved revision once with a fresh key')
        const draftRemains = await recoveryPage.evaluate(key => localStorage.getItem(key) ?? sessionStorage.getItem(key), key)
        if (draftRemains) throw new Error('Clean receipt left a draft after the restart')
      }
    } finally {
      await recoveryContext.close()
    }
  }

  try {
    await setNow(beforeCheckout)
    for (const [mode, alert] of [['empty', 'No request categories are available'], ['retired', null], ['offline', 'Request categories unavailable']]) {
      catalog = 'active'
      await openReview('request')
      const original = await loseSubmissionReply(true)
      catalog = mode
      await target.reload(navigation)
      if (alert) await target.getByText(alert, { exact: true }).waitFor()
      await recoverReceipt(original, 'request')
    }

    catalog = 'empty'
    await openReview('request')
    const beforeEmpty = submissions.length
    await submit.click()
    await target.getByRole('alert').filter({ hasText: 'Check this step' }).waitFor()
    if (submissions.length !== beforeEmpty) throw new Error('Never-sent request was submittable with an empty catalog')

    catalog = 'active'
    await openReview('request')
    const unsavedRequest = await loseSubmissionReply(false)
    catalog = 'offline'
    await submit.click()
    const unavailable = target.getByRole('alert').filter({ hasText: 'Request categories unavailable' })
    await unavailable.waitFor()
    const beforeRejected = submissions.length
    await submit.click()
    if (submissions.length !== beforeRejected) throw new Error('Definitively rejected replay still allowed submission with no current category catalog')
    catalog = 'retired'
    await unavailable.getByRole('button', { name: 'Retry', exact: true }).click()
    await target.getByRole('button', { name: 'Choose another category', exact: true }).click()
    await target.waitForFunction(() => document.activeElement?.id === 'category')
    if (await target.getByRole('textbox', { name: 'Title', exact: true }).inputValue() !== requestData.title) throw new Error('Category correction lost the request details')
    await target.getByRole('combobox', { name: 'Category', exact: true }).click()
    await target.getByRole('option', { name: 'Audio production', exact: true }).click()
    for (let step = 1; step < 4; step += 1) await next.click()
    await submit.click()
    await target.getByRole('heading', { name: 'Submission received' }).waitFor()
    if (submissions.at(-1).submissionId !== unsavedRequest.submissionId || submissions.at(-1).data.category !== 'audio') throw new Error('Category correction lost the existing draft identity')

    await openReview('booking')
    const original = await loseSubmissionReply(true)
    await setNow(afterCheckout)
    await target.reload(navigation)
    await recoverReceipt(original, 'booking')

    const beforeInvalid = submissions.length
    await openReview('booking')
    await submit.click()
    await target.waitForFunction(() => document.activeElement?.id === 'checkout-date')
    if (submissions.length !== beforeInvalid) throw new Error('Never-sent booking bypassed the future-checkout validation')

    await setNow(beforeCheckout)
    await openReview('booking')
    await loseSubmissionReply(false)
    await setNow(afterCheckout)
    await target.reload(navigation)
    await submit.click()
    await target.waitForFunction(() => document.activeElement?.id === 'checkout-date')
    await target.getByText('Choose a date and time in the future.', { exact: true }).first().waitFor()
    await checkRevisedDrafts(390)
    await checkRevisedDrafts(1440)
    if (receipts.size !== 5 || failures.length) throw new Error(JSON.stringify({ receipts: receipts.size, failures }))
    return { passed: ['request replays with empty, retired, or unavailable categories', 'rejected request replay guides same-draft category correction', 'equipment replays after checkout', 'expired fresh and rejected booking drafts focus checkout', 'confirmed mismatch opens the locked receipt and starts a separate draft only by explicit choice in all three flows at 390px and 1440px'] }
  } finally {
    await context.close()
  }
}
