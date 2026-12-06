async (page) => {
  const origin = new URL(page.url()).origin
  if (!/^http:\/\/127\.0\.0\.1:\d+$/.test(origin)) throw new Error('Use an isolated loopback request app.')
  const context = await page.context().browser().newContext({ timezoneId: 'Pacific/Auckland' })
  const venueId = '11111111-1111-4111-8111-111111111111'
  const dates = []
  const failures = []
  const submissions = []
  const receipts = new Map()
  async function fulfillPublicApi(route) {
    if (new URL(route.request().url()).pathname.startsWith('/api/notify/')) return route.fulfill({ json: { ok: true } })
    const body = route.request().postDataJSON()
    const operation = body?.operation
    if (operation === 'submitRequest') {
      const { submissionId, data } = body.input
      if (!/^[a-f0-9-]{36}$/i.test(submissionId)) throw new Error('Missing submission identity')
      submissions.push(submissionId)
      if (!receipts.has(submissionId)) {
        receipts.set(submissionId, { id: submissionId, title: data.title, trackingCode: 'REQ-' + String(receipts.size + 1).padStart(12, '0') })
      }
      return route.fulfill({ json: receipts.get(submissionId) })
    }
    if (operation === 'listRequestCategories') return route.fulfill({ json: [{ value: 'video', label: 'Video production' }] })
    if (operation === 'getVenueCatalog') return route.fulfill({ json: { venues: [{ id: venueId, name: 'Main hall', description: null }], timeZone: 'America/New_York' } })
    if (operation === 'listEquipmentKits') return route.fulfill({ json: [] })
    if (operation === 'listVenueEvents') return route.fulfill({ json: [] })
    if (operation === 'getVenueAvailability') {
      dates.push(body.input.date)
      return route.fulfill({ json: [{ venueId, venueName: 'Main hall', slotStart: '2026-11-18T22:00:00Z', slotEnd: '2026-11-18T22:30:00Z', available: true, timeZone: 'America/New_York' }] })
    }
    const { pathname } = new URL(route.request().url())
    throw new Error(`Unexpected protocol browser API: ${route.request().method()} ${pathname} ${operation ?? ''}`)
  }
  await context.route('**/api/**', fulfillPublicApi)
  async function newPage(path, browserContext = context) {
    const target = await browserContext.newPage()
    target.on('pageerror', error => failures.push(error.message))
    await target.clock.setFixedTime(new Date('2026-11-18T20:00:00Z'))
    await target.goto(origin + path)
    return target
  }
  async function saved(target, kind, check) {
    await target.waitForFunction(({ kind, check }) => {
      const raw = sessionStorage.getItem(`moc-request-public-draft-${kind}-v2`)
      return raw && JSON.stringify(JSON.parse(raw).data).includes(check)
    }, { kind, check })
  }
  try {
    const first = await newPage('/request')
    const second = await newPage('/request')
    await second.getByRole('textbox', { name: 'Title', exact: true }).waitFor()
    await first.getByRole('textbox', { name: 'Title', exact: true }).fill('Tab A title')
    await saved(first, 'request', 'Tab A title')
    await second.getByRole('textbox', { name: 'Requested by', exact: true }).fill('Tab B requester')
    await saved(second, 'request', 'Tab B requester')
    async function draftId(target) {
      return target.evaluate(() => JSON.parse(sessionStorage.getItem('moc-request-public-draft-request-v2'))?.submissionId)
    }
    const [firstId, secondId] = await Promise.all([draftId(first), draftId(second)])
    if (!firstId || !secondId || firstId === secondId) throw new Error('Separately started drafts did not get separate identities at first save')
    await first.reload()
    await second.reload()
    if (await first.getByRole('textbox', { name: 'Title', exact: true }).inputValue() !== 'Tab A title') throw new Error('Tab A draft was lost')
    if (await second.getByRole('textbox', { name: 'Requested by', exact: true }).inputValue() !== 'Tab B requester') throw new Error('Tab B draft was lost')
    if (await second.getByRole('textbox', { name: 'Title', exact: true }).inputValue() !== '') throw new Error('Divergent drafts were silently merged')
    if (await draftId(first) !== firstId || await draftId(second) !== secondId) throw new Error('Reload rotated an existing draft identity')

    await first.getByLabel('Due date date', { exact: true }).fill('2030-10-12')
    await saved(first, 'request', '2030-10-12')
    await first.goto(origin + '/')
    await first.goto(origin + '/request')
    if (await first.getByLabel('Due date date', { exact: true }).inputValue() !== '2030-10-12') throw new Error('Partial request date was lost during navigation')
    if (await first.getByLabel('Due date time', { exact: true }).inputValue() !== '') throw new Error('Partial request date invented a time')
    await first.getByRole('textbox', { name: 'Title', exact: true }).fill('😀'.repeat(120))
    await first.getByRole('textbox', { name: 'Requested by', exact: true }).fill('Requester')
    await first.getByLabel('Due date time', { exact: true }).fill('14:30')
    await first.getByRole('button', { name: 'Next', exact: true }).click()
    await first.getByRole('textbox', { name: 'Who', exact: true }).waitFor()
    await first.goto(origin + '/booking')
    await first.getByLabel('Checkout time', { exact: true }).fill('14:30')
    await saved(first, 'booking', '14:30')
    await first.reload()
    if (await first.getByLabel('Checkout time', { exact: true }).inputValue() !== '14:30') throw new Error('Partial booking time was lost on reload')

    for (const width of [1440, 390]) {
      await first.setViewportSize({ width, height: 900 })
      await first.goto(origin + '/')
      await first.evaluate(() => {
        const key = 'moc-request-public-draft-request-v2'
        const data = { title: 'Old category work', requestedBy: 'Requester', category: 'retired', dueDate: '2030-10-12T14:00', who: '', what: '', whenText: '', whereText: '', why: '', how: '', flow: '' }
        localStorage.setItem(key, JSON.stringify({ step: 1, data }))
        sessionStorage.removeItem(key)
      })
      await first.goto(origin + '/request')
      await first.getByText('This category is no longer available. Choose another category.').waitFor()
      const next = first.getByRole('button', { name: 'Next', exact: true })
      const category = first.getByRole('combobox', { name: 'Category', exact: true })
      await next.press('Enter')
      await first.waitForFunction(() => document.activeElement?.id === 'category')
      const associatedError = await category.evaluate(control => {
        const error = document.getElementById(control.getAttribute('aria-describedby') ?? '')
        return control.labels[0]?.htmlFor === control.id && control.getAttribute('aria-invalid') === 'true' && error?.textContent
      })
      if (!associatedError?.includes('no longer available')) throw new Error('Retired category error was not associated with the labeled chooser')
      const savedCategory = await first.evaluate(() => JSON.parse(sessionStorage.getItem('moc-request-public-draft-request-v2')).data.category)
      if (savedCategory !== 'retired') throw new Error('Unavailable category was silently replaced')
      await category.press('ArrowDown')
      await first.getByRole('option', { name: 'Video production', exact: true }).waitFor()
      if (!await first.getByRole('option', { name: 'retired (unavailable)', exact: true }).isDisabled()) throw new Error('Unavailable category can be reselected')
      // The popup can be visible before its initial option receives keyboard focus.
      await first.getByRole('option').and(first.locator(':focus')).waitFor()
      await first.keyboard.press('ArrowDown')
      await first.waitForFunction(() => document.activeElement?.getAttribute('role') === 'option' && document.activeElement.textContent.trim() === 'Video production')
      await first.keyboard.press('Enter')
      await category.getByText('Video production', { exact: true }).waitFor()
      if (await category.getAttribute('aria-invalid') === 'true' || await category.getAttribute('aria-describedby')) throw new Error('Category replacement retained the earlier error')
      if (await first.getByRole('textbox', { name: 'Title', exact: true }).inputValue() !== 'Old category work') throw new Error('Category replacement lost the request title')
      await next.press('Enter')
      await first.getByRole('textbox', { name: 'Who', exact: true }).waitFor()
    }
    await first.setViewportSize({ width: 1280, height: 720 })

    await first.goto(origin + '/venue')
    await first.locator('#venue').click()
    await first.getByRole('option', { name: 'Main hall', exact: true }).click()
    await first.waitForFunction(() => Boolean(sessionStorage.getItem('moc-request-public-draft-venue-v2')))
    await first.getByRole('button', { name: 'Wed Nov 18 2026', exact: true }).waitFor()
    if (await first.getByRole('button', { name: 'Wed Nov 18 2026', exact: true }).isDisabled()) throw new Error('Venue-local today was disabled for an ahead-of-venue visitor')
    const venueDraft = await first.evaluate(() => JSON.parse(sessionStorage.getItem('moc-request-public-draft-venue-v2')).data)
    if (venueDraft.bookingDate !== '2026-11-18' || dates.at(-1) !== '2026-11-18') throw new Error('Initial venue calendar date used the visitor zone')
    await first.getByRole('button', { name: 'Thu Nov 19 2026', exact: true }).click()
    if (!(await first.getByRole('button', { name: 'Wed Nov 18 2026', exact: true }).getAttribute('class')).includes('text-brand')) throw new Error('Today highlight used the visitor zone')
    await first.getByRole('button', { name: 'Next month', exact: true }).click()
    await first.getByRole('button', { name: 'Today', exact: true }).click()
    await first.getByRole('button', { name: 'Wed Nov 18 2026', exact: true }).click()
    await first.locator('#venue-repeat').click()
    await first.getByRole('option', { name: 'Custom…', exact: true }).click()
    await first.getByRole('checkbox', { name: 'Wed', exact: true }).uncheck()
    await saved(first, 'venue', '"weekdays":[]')
    await first.goto(origin + '/')
    await first.getByText('Venue booking draft', { exact: true }).waitFor()
    await first.goto(origin + '/venue')
    await first.getByLabel('Recurrence end', { exact: true }).waitFor()
    if (await first.getByRole('checkbox', { name: 'Wed', exact: true }).isChecked()) throw new Error('Incomplete weekly recurrence was overwritten')
    for (const disableWebLocks of [false, true]) {
      const legacyContext = await page.context().browser().newContext({ timezoneId: 'Pacific/Auckland' })
      const receiptCount = receipts.size
      const submissionCount = submissions.length
      try {
        if (disableWebLocks) await legacyContext.addInitScript(() => Object.defineProperty(navigator, 'locks', { value: undefined }))
        await legacyContext.route('**/api/**', fulfillPublicApi)
        const left = await newPage('/', legacyContext)
        await left.evaluate(() => localStorage.setItem('moc-request-public-draft-request-v2', JSON.stringify({
          step: 4,
          data: {
            title: 'Shared legacy review', requestedBy: 'Requester', dueDate: '2099-11-30T14:00', category: 'video',
            who: 'Team', what: 'Record', whenText: 'Sunday', whereText: 'Hall', why: 'Archive', how: 'Camera', flow: '',
          },
        })))
        const right = await newPage('/', legacyContext)
        await left.reload()
        await Promise.all([left, right].map(target => target.getByRole('button', { name: 'Continue', exact: true }).click()))
        const submitButtons = [left, right].map(target => target.getByRole('button', { name: 'Submit', exact: true }))
        await Promise.all(submitButtons.map(button => button.waitFor()))
        await Promise.all(submitButtons.map(button => button.click()))
        await Promise.all([left, right].map(target => target.getByRole('heading', { name: 'Submission received' }).waitFor()))
        const [leftCode, rightCode] = await Promise.all([left, right].map(target => target.getByText(/^REQ-[0-9]{12}$/).textContent()))
        if (!leftCode || leftCode !== rightCode || receipts.size !== receiptCount + 1 || submissions.length !== submissionCount + 2) {
          throw new Error('Concurrent Continue and Submit did not replay one shared legacy draft')
        }
        for (const target of [left, right]) {
          const retained = await target.evaluate(() => {
            const key = 'moc-request-public-draft-request-v2'
            return localStorage.getItem(key) ?? sessionStorage.getItem(key)
          })
          if (retained) throw new Error('Accepted shared legacy draft remained on this tab')
        }
      } finally {
        await legacyContext.close()
      }
    }

    if (failures.length) throw new Error(failures.join('\n'))
    await first.screenshot({ path: 'output/playwright/request-protocol.png', fullPage: true })
    console.log(JSON.stringify({ crossTabIsolation: true, oneReceiptForConcurrentLegacyContinue: true, legacyContinueWithoutWebLocks: true, partialDateTimePersistence: true, unavailableCategoryRequiresChoice: true, recurrenceIntermediateRestores: true, visitorZone: 'Pacific/Auckland', calendarZone: 'America/New_York', initialVenueDate: venueDraft.bookingDate }))
  } catch (error) {
    const targets = context.pages()
    console.log(await targets[0]?.locator('body').innerText())
    if (targets[0]) await targets[0].screenshot({ path: 'output/playwright/request-protocol-failure.png', fullPage: true })
    throw new Error(error.message + '\nControls: ' + JSON.stringify(await targets[0]?.locator('button,input,[role=combobox]').evaluateAll(nodes => nodes.map(node => ({ tag: node.tagName, role: node.getAttribute('role'), name: node.getAttribute('aria-label'), labelledBy: node.getAttribute('aria-labelledby'), id: node.id, text: node.textContent })))))
  } finally { await context.close() }
}
