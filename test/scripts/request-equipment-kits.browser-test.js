async (initialPage) => {
  const origin = new URL(initialPage.url()).origin
  if (!/^http:\/\/127\.0\.0\.1:\d+$/.test(origin)) throw new Error('Use an isolated loopback preview.')
  const first = { id: '3f49d4fd-cdb8-456d-a514-244b97a06001', name: 'Sunday livestream', quantities: { Camera: 3, Mixer: 1 } }
  const second = { id: '3f49d4fd-cdb8-456d-a514-244b97a06002', name: 'Studio livestream', quantities: { Camera: 2, 'Wireless Microphone': 2 } }
  const capture = 'output/quality/workflow/kits'
  for (const width of [1280, 390]) {
    const context = await initialPage.context().browser().newContext({ viewport: { width, height: 844 }, hasTouch: width < 768, reducedMotion: 'reduce' })
    let kits = []
    let fail = false
    let payload
    let reads = 0
    const errors = []
    await context.route('**/*', route => new URL(route.request().url()).origin === origin ? route.continue() : route.abort())
    await context.route('**/api/**', async route => {
      const request = route.request()
      if (new URL(request.url()).pathname.startsWith('/api/notify/')) return route.fulfill({ json: { ok: true } })
      const { operation, input } = request.postDataJSON()
      if (operation === 'listEquipmentKits') {
        if (!input.workspaceId || input.workspaceId !== request.headers()['x-moc-workspace']) throw new Error('Kit reads must carry matching workspace IDs.')
        reads++
        if (fail) return route.fulfill({ status: 503, json: { error: { code: 'unavailable', message: 'Kit list interrupted.' } } })
        return route.fulfill({ json: kits })
      }
      if (operation === 'submitBooking') {
        payload = input.data
        return route.fulfill({ json: { bookingId: first.id, trackingCode: 'BKG-123456ABCDEF', title: input.data.title } })
      }
      throw new Error(`Unexpected operation: ${operation}`)
    })
    await context.addInitScript(() => localStorage.setItem('moc-request-public-draft-booking-v2', JSON.stringify({
      step: 2, data: {
        title: 'Livestream request', bookedBy: 'Alex', checkedOutAt: '2099-12-02T09:00', expectedReturnAt: '2099-12-02T11:00',
        requestedEquipment: ['Projector'], requestedEquipmentQuantities: { Projector: 1 }, otherEquipment: '',
      },
    })))
    const page = await context.newPage()
    page.on('pageerror', error => errors.push(error.message))
    try {
      const picker = page.getByRole('combobox', { name: 'Equipment kit', exact: true })
      const firstRead = page.waitForResponse(response => response.request().postData()?.includes('listEquipmentKits') === true)
      await page.goto(origin + '/booking')
      await page.getByRole('button', { name: 'Increase Projector', exact: true }).waitFor()
      await firstRead
      if (!reads || await picker.count()) throw new Error('Empty equipment kits should preserve the manual form.')
      kits = [first, second]
      fail = true
      await page.reload()
      await page.getByText('Kit list interrupted.', { exact: true }).waitFor()
      if (!(await page.getByRole('button', { name: 'Increase Camera', exact: true }).isEnabled())) throw new Error('A kit failure blocked manual equipment selection.')
      fail = false
      await page.getByRole('button', { name: 'Retry', exact: true }).click()
      await picker.click()
      await page.getByRole('option', { name: first.name, exact: true }).click()
      await page.screenshot({ path: `${capture}/request-kit-picker-${width}.png` })
      const apply = page.getByRole('button', { name: 'Apply kit', exact: true })
      await apply.click()
      await page.getByRole('status').filter({ hasText: `Applied ${first.name}` }).waitFor({ state: 'attached' })
      const camera = page.getByRole('group', { name: 'Camera', exact: true })
      const mixer = page.getByRole('group', { name: 'Mixer', exact: true })
      await camera.getByText('3', { exact: true }).waitFor()
      await mixer.getByText('1', { exact: true }).waitFor()
      await picker.click()
      await page.getByRole('option', { name: second.name, exact: true }).click()
      await apply.click()
      await camera.getByText('2', { exact: true }).waitFor()
      await mixer.getByText('1', { exact: true }).waitFor()
      await page.getByRole('button', { name: 'Increase Camera', exact: true }).click()
      await camera.getByText('3', { exact: true }).waitFor()
      await page.screenshot({ path: `${capture}/request-kit-quantities-${width}.png` })
      await page.getByRole('button', { name: 'Next', exact: true }).click()
      await page.getByRole('button', { name: 'Submit', exact: true }).click()
      await page.getByText('BKG-123456ABCDEF', { exact: true }).waitFor()
      const expected = { Projector: 1, Camera: 3, Mixer: 1, 'Wireless Microphone': 2 }
      if (errors.length || JSON.stringify(payload.requestedEquipmentQuantities) !== JSON.stringify(expected) || Object.hasOwn(payload, 'equipmentIds')) {
        throw new Error(JSON.stringify({ payload, errors }))
      }
    } finally {
      await context.close()
    }
  }
  return 'Verified no kits, retry, two kits, per-item edits and ordinary booking submission at desktop and phone widths.'
}
