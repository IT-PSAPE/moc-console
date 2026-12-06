async (initialPage) => {
  const origin = new URL(initialPage.url()).origin
  if (!/^http:\/\/127\.0\.0\.1:\d+$/.test(origin)) throw new Error('Use an isolated loopback preview.')
  const workspace = { id: 'c9ef1f6e-b577-4c33-a05d-2bdb17a39f8f', name: 'Media team', slug: 'media-team', description: null }
  const user = { id: 'kit-tester', email: 'kits@example.test', name: 'Alex', surname: 'Media', emailVerified: true, image: null }
  const role = { id: 'editor', name: 'Editor', can_create: true, can_read: true, can_update: true, can_delete: true, can_manage_roles: false }
  const kitName = 'Sunday livestream'
  const capture = 'output/quality/workflow/kits'
  const empty = new Set(['equipment.list', 'requests.list', 'requests.listArchived', 'requests.listAssignedIds', 'requests.listAssignees', 'venueBookings.list', 'bookings.list'])
  for (const width of [1280, 390, 320]) {
    const context = await initialPage.context().browser().newContext({ viewport: { width, height: 844 }, hasTouch: width < 768, reducedMotion: 'reduce' })
    const errors = []
    let kit = null
    let refused = true
    let attempt
    let replayed = false
    await context.route('**/*', route => new URL(route.request().url()).origin === origin ? route.continue() : route.abort())
    await context.route('**/api/**', async route => {
      const request = route.request()
      const path = new URL(request.url()).pathname
      if (path === '/api/auth/get-session') return route.fulfill({ json: { user, session: { id: 'test-session', userId: user.id, expiresAt: '2099-01-01T00:00:00Z' } } })
      const { input, operation } = request.postDataJSON() ?? {}
      const key = `${path.split('/').at(-1)}.${operation}`
      let json
      if (key === 'workspaces.directory') json = { workspaces: [workspace], memberships: [{ workspaceId: workspace.id, userId: user.id, role }] }
      else if (key === 'users.getProfile') json = { ...user, avatarUrl: null, telegramChatId: null }
      else if (key === 'users.getPreferences') json = { defaultCalendarView: 'week' }
      else if (key.startsWith('equipmentKits.')) {
        if (request.headers()['x-moc-workspace'] !== workspace.id) throw new Error('Kit operation missed the workspace.')
        if (key === 'equipmentKits.list') json = kit ? [kit] : []
        else if (key === 'equipmentKits.create') {
          if (refused) {
            refused = false
            attempt = input
            return route.fulfill({ status: 503, json: { error: { code: 'unavailable', message: 'Connection lost. Try again.' } } })
          }
          if (input.id !== attempt.id || input.name !== kitName || input.quantities.Camera !== 2 || input.quantities.Mixer !== 1) throw new Error('Retry changed the kit payload.')
          replayed = true
          json = kit = { ...input, updatedAt: '2026-11-26T12:00:00.000001Z' }
        } else if (key === 'equipmentKits.update') {
          if (input.updatedAt !== kit.updatedAt || input.quantities.Camera !== 3) throw new Error('Kit update lost the version or the edited quantity.')
          json = kit = { ...input, updatedAt: '2026-11-26T12:00:01.000001Z' }
        } else if (key === 'equipmentKits.delete') {
          if (input.expectedUpdatedAt !== kit.updatedAt) throw new Error('Kit deletion lost the version.')
          json = kit = null
        }
      } else if (empty.has(key) || key === 'requests.listCategories') json = []
      else json = null
      return route.fulfill({ json })
    })
    const page = await context.newPage()
    page.on('pageerror', error => errors.push(error.message))
    const newKit = page.getByRole('button', { name: 'New kit', exact: true })
    const nameField = page.getByRole('textbox', { name: 'Kit name', exact: true })
    const opener = page.getByRole('combobox', { name: 'Open equipment kit' })
    const cancel = page.getByRole('button', { name: 'Cancel', exact: true })
    const save = page.getByRole('button', { name: 'Save kit', exact: true })
    const remove = page.getByRole('button', { name: 'Delete kit', exact: true })
    const confirm = page.getByRole('alertdialog')

    async function expectFocus(control) {
      try {
        await control.and(page.locator(':focus')).waitFor({ state: 'attached', timeout: 5_000 })
      } catch (error) {
        const active = await page.locator(':focus').first().evaluate(element => element.outerHTML.slice(0, 260)).catch(() => '(none)')
        const heading = await page.getByRole('dialog').getByRole('heading').textContent()
        throw new Error(`At ${width}px in ${heading} expected focus on ${control.toString()}, got ${active}`, { cause: error })
      }
    }

    async function openExistingKit() {
      await opener.press('Enter')
      await page.getByRole('option', { name: kitName, exact: true }).press('Enter')
      await expectFocus(nameField)
    }
    try {
      await page.goto(origin + '/equipment')
      await page.getByRole('button', { name: 'Kits', exact: true }).click()
      await page.getByText('No equipment kits yet.', { exact: true }).waitFor()
      await newKit.press('Enter')
      await expectFocus(nameField)
      await page.keyboard.press('Tab')
      await expectFocus(page.getByRole('spinbutton', { name: 'Wireless Microphone quantity', exact: true }))
      await cancel.press('Enter')
      await expectFocus(newKit)
      await page.keyboard.press('Enter')
      await expectFocus(nameField)
      await page.keyboard.type(kitName)
      await page.getByRole('spinbutton', { name: 'Camera quantity', exact: true }).fill('2')
      await page.getByRole('spinbutton', { name: 'Mixer quantity', exact: true }).fill('1')
      await save.press('Enter')
      const notices = page.getByRole('region', { name: 'Notifications', exact: true })
      const notice = notices.getByText('Connection lost. Try again.', { exact: true })
      await notice.waitFor()
      const notification = notices.getByRole('dialog').filter({ hasText: "Couldn't save kit" }).first()
      await notification.waitFor()
      if (await notices.getAttribute('aria-live') !== 'polite' || await notification.getAttribute('aria-hidden') === 'true') throw new Error('Kit error is not announced or accessible.')
      await page.keyboard.press('F6')
      const dismiss = notification.getByRole('button', { name: 'Dismiss', exact: true })
      await dismiss.waitFor()
      await page.keyboard.press('Tab')
      await page.keyboard.press('Tab')
      if (!await dismiss.evaluate(element => element === document.activeElement)) throw new Error('Kit error dismiss button is not reachable by keyboard.')
      await page.keyboard.press('Enter')
      await notice.waitFor({ state: 'hidden' })
      if (await page.getByRole('spinbutton', { name: 'Camera quantity', exact: true }).inputValue() !== '2') throw new Error('Failed save lost the kit draft.')
      const saveBox = await save.boundingBox()
      const saveReachable = await save.evaluate(element => {
        const rect = element.getBoundingClientRect()
        const target = document.elementFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2)
        return Boolean(target && (target === element || element.contains(target)))
      })
      if (!saveBox || !saveReachable) throw new Error(`Save is not reachable at ${width}px after a dismissed error.`)
      await save.press('Enter')
      await expectFocus(newKit)
      await openExistingKit()
      await cancel.press('Enter')
      await expectFocus(opener)
      await openExistingKit()
      await page.getByRole('heading', { name: 'Edit equipment kit', exact: true }).waitFor()
      const camera = page.getByRole('spinbutton', { name: 'Camera quantity', exact: true })
      if (await camera.inputValue() !== '2') throw new Error('Stored kit lost a quantity.')
      await camera.fill('3')
      await page.getByRole('button', { name: 'Save kit', exact: true }).scrollIntoViewIfNeeded()
      await page.screenshot({ path: `${capture}/console-kit-${width}.png` })
      await save.press('Enter')
      await expectFocus(opener)
      await openExistingKit()
      if (await camera.inputValue() !== '3') throw new Error('Updated quantity was not saved.')
      await remove.press('Enter')
      await confirm.getByRole('button', { name: 'Cancel', exact: true }).press('Enter')
      await expectFocus(remove)
      await page.keyboard.press('Enter')
      await confirm.getByRole('button', { name: 'Delete kit', exact: true }).press('Enter')
      await page.getByText('No equipment kits yet.', { exact: true }).waitFor()
      await expectFocus(newKit)
      if (!replayed || errors.length || kit) throw new Error(JSON.stringify({ replayed, errors, kit }))
    } finally {
      await context.close()
    }
  }
  return 'Verified kit form recovery and keyboard focus at 1280px, 390px and 320px.'
}
