async (page) => {
  const origin = new URL(page.url()).origin
  if (!/^http:\/\/127\.0\.0\.1:\d+$/.test(origin)) throw new Error('Use an isolated loopback server.')
  await page.unrouteAll({ behavior: 'ignoreErrors' })
  await page.setViewportSize({ width: 390, height: 844 })
  await page.clock.setFixedTime(new Date('2027-04-01T12:00:00Z'))

  const venueId = '00000000-0000-4000-8000-000000000003'
  const eventId = '00000000-0000-4000-8000-000000000004'
  const attemptId = '00000000-0000-4000-8000-000000000005'
  const replacementVenueId = '00000000-0000-4000-8000-000000000006'
  const priorAttemptId = '00000000-0000-4000-8000-000000000007'
  const trackingCode = 'VEN-ABC123DEF456'
  const timeZone = 'Pacific/Easter'
  const bookingDate = '2027-04-03'
  const originalStart = '2027-04-03T21:30:00-05:00'
  const earlier = '2027-04-04T02:30:00.000Z'
  const adjacent = '2027-04-04T03:00:00.000Z'
  const later = '2027-04-04T03:30:00.000Z'
  const updatedAt = '2027-03-18T12:00:00Z'
  const submitted = []
  const patches = []
  const failures = []
  const unavailable = new Set()
  let catalog = 'active'
  let slotServiceOffline = true
  let allowLookup = true
  let rejectNextPatch = true
  let submitMode = 'conflict'
  let tracked = {
    id: venueId, trackingCode, title: 'Choir rehearsal', status: 'booked', type: 'venue_booking',
    requestedBy: 'Choir team', venueId, venueName: 'Main hall', venueDescription: null,
    eventId, eventName: 'Choir rehearsal', eventOther: null, timeZone, updatedAt, createdAt: updatedAt,
    startsAt: originalStart, endsAt: adjacent, slotStarts: [originalStart], recurrence: null, occurrences: [],
  }

  page.on('pageerror', error => failures.push(error.message))
  await page.route('**/api/**', async route => {
    const request = route.request()
    const { pathname } = new URL(request.url())
    const body = request.method() === 'GET' ? null : request.postDataJSON()
    if (pathname === '/api/platform/publicSubmissions') {
      switch (body?.operation) {
        case 'getVenueCatalog': return route.fulfill({ json: { venues: catalog === 'venue-retired'
          ? [{ id: replacementVenueId, name: 'Side hall', description: null }]
          : [{ id: venueId, name: 'Main hall', description: null }], timeZone } })
        case 'listVenueEvents': return route.fulfill({ json: catalog === 'event-retired' ? [] : [{ id: eventId, name: 'Choir rehearsal', description: null }] })
        case 'getVenueAvailability': {
          if (slotServiceOffline) return route.fulfill({ status: 503, json: { error: { code: 'unavailable', message: 'Times offline' } } })
          const slots = body.input.date === bookingDate ? [earlier, adjacent, later] : []
          return route.fulfill({ json: slots.map(slotStart => ({
            venueId, venueName: 'Main hall', slotStart, timeZone, available: !unavailable.has(slotStart),
            slotEnd: new Date(Date.parse(slotStart) + 30 * 60_000).toISOString(),
          })) })
        }
        case 'submitVenueBooking': {
          submitted.push(body.input)
          if (submitMode === 'conflict') {
            unavailable.add(earlier)
            return route.fulfill({ status: 409, json: { error: { code: 'venue_slot_conflict', message: 'One or more selected times have already been booked.' } } })
          }
          const startsAt = submitMode === 'replacement' ? later : earlier
          return route.fulfill({ json: {
            id: venueId, trackingCode, title: 'Choir rehearsal', startsAt,
            endsAt: new Date(Date.parse(startsAt) + 30 * 60_000).toISOString(),
          } })
        }
      }
    }
    if (pathname === '/api/public/submissions') {
      if (request.method() === 'POST') return route.fulfill(allowLookup ? { json: { submission: tracked } } : { status: 503, json: { error: 'Lookup offline' } })
      if (request.method() === 'PATCH') {
        patches.push(body)
        if (rejectNextPatch) {
          rejectNextPatch = false
          unavailable.add(adjacent)
          return route.fulfill({ status: 409, json: { error: 'One or more selected times have already been booked.', code: 'venue_slot_conflict' } })
        }
        tracked = { ...tracked, ...body.data, startsAt: later, endsAt: '2027-04-04T04:00:00.000Z', updatedAt: '2027-04-01T14:00:00Z' }
        return route.fulfill({ json: { submission: tracked } })
      }
    }
    if (pathname.startsWith('/api/notify/')) return route.fulfill({ json: { ok: true } })
    failures.push(pathname + ' ' + body?.operation)
    return route.fulfill({ status: 404, json: { error: 'Fixture missing' } })
  })

  async function openReview(canReplay) {
    await page.evaluate(({ attemptId, canReplay, bookingDate, eventId, originalStart, venueId }) => {
      sessionStorage.clear()
      localStorage.clear()
      sessionStorage.setItem('moc-request-public-draft-venue-v2', JSON.stringify({
        step: 2, submissionId: attemptId, canReplay,
        data: { requestedBy: 'Choir team', venueId, eventId, eventOther: '', bookingDate, slotStarts: [originalStart], recurrence: null },
      }))
    }, { attemptId: canReplay ? priorAttemptId : attemptId, canReplay, bookingDate, eventId, originalStart, venueId })
    await page.goto(origin + '/venue')
    await page.getByRole('group', { name: 'Review venue booking' }).waitFor()
  }

  function submitButton() {
    return page.getByRole('button', { name: 'Submit', exact: true })
  }
  function recoveryAlert(text) {
    return page.getByRole('alert').filter({ hasText: text })
  }
  async function assertSlot(label, pressed) {
    await page.waitForFunction(({ label, pressed }) => Array.from(document.querySelectorAll('button')).some(button =>
      button.getAttribute('aria-label') === label && !button.disabled && button.getAttribute('aria-pressed') === String(pressed)
    ), { label, pressed })
  }

  // Positions are only final once the entrance animations have finished.
  async function settleMotion() {
    await page.evaluate(() => Promise.all(document.getAnimations().filter(animation => Number.isFinite(animation.effect?.getComputedTiming().endTime)).map(animation => animation.finished.catch(() => undefined))))
  }

  await page.goto(origin)
  await openReview(false)
  const loadingError = recoveryAlert("Availability couldn't be loaded")
  await loadingError.waitFor({ timeout: 20000 })
  const review = page.getByRole('group', { name: 'Review venue booking' })
  await review.getByText('Sat 3 Apr, 21:30 GMT-5', { exact: true }).waitFor()
  await review.getByText('Sat 3 Apr, 21:00 GMT-6', { exact: true }).waitFor()
  await submitButton().click()
  await recoveryAlert('Check this step').waitFor()
  if (submitted.length !== 0) throw new Error('An unsent draft could submit with no slot data')
  for (const width of [1440, 390]) {
    await page.setViewportSize({ width, height: 844 })
    await settleMotion()
    const errorBounds = await loadingError.boundingBox()
    const buttonBounds = await submitButton().boundingBox()
    if (!errorBounds || !buttonBounds || buttonBounds.y - errorBounds.y - errorBounds.height > 24) throw new Error('Review recovery is detached from Submit at ' + width)
    if (await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)) throw new Error('Review recovery overflows at ' + width)
  }
  await page.screenshot({ path: 'output/playwright/request-venue-review-recovery-390.png', fullPage: true })
  slotServiceOffline = false
  await loadingError.getByRole('button', { name: 'Retry', exact: true }).click()
  await submitButton().click()
  await recoveryAlert('Selected times unavailable').getByRole('button', { name: 'Change booking times' }).click()
  await page.waitForFunction(() => document.activeElement?.id === 'venue-slots')
  await page.getByRole('button', { name: '21:30 GMT-5, unavailable', exact: true }).waitFor()
  await assertSlot('21:30 GMT-6', false)
  await page.getByRole('button', { name: '21:30 GMT-6', exact: true }).click()
  await page.getByRole('button', { name: 'Next', exact: true }).click()
  if (!await submitButton().isEnabled()) throw new Error('Replacement slot did not restore review submission')
  if (submitted.length !== 1 || submitted[0].data.slotStarts[0] !== originalStart) throw new Error('Equivalent draft slot was mutated before replay')
  submitMode = 'replacement'
  await submitButton().click()
  await page.getByRole('heading', { name: 'Submission received' }).waitFor()
  if (submitted[1].submissionId !== attemptId || submitted[1].data.slotStarts[0] !== later) throw new Error('Replacement submission lost its stable identity or exact slot')

  for (const field of ['venue', 'event']) {
    catalog = field + '-retired'
    await openReview(false)
    const title = field === 'venue' ? 'Venue unavailable' : 'Event unavailable'
    await recoveryAlert(title).waitFor()
    const sentBefore = submitted.length
    await submitButton().click()
    await recoveryAlert('Check this step').waitFor()
    if (submitted.length !== sentBefore) throw new Error('Retired ' + field + ' still appeared submittable')
    await recoveryAlert(title).getByRole('button', { name: 'Choose another ' + field }).click()
    await page.waitForFunction(field => document.activeElement?.id === field, field)
  }

  submitMode = 'replay'
  await openReview(true)
  await submitButton().click()
  await page.getByRole('heading', { name: 'Submission received' }).waitFor()
  if (submitted.at(-1).submissionId !== priorAttemptId || submitted.at(-1).data.slotStarts[0] !== originalStart) throw new Error('Replay lost the prior submission identity or payload')

  catalog = 'active'
  await page.goto(origin + '/track')
  await page.getByRole('textbox', { name: 'Tracking code' }).fill(trackingCode)
  await page.getByRole('button', { name: 'Search', exact: true }).click()
  const savedWindow = page.getByRole('group', { name: 'Submission details' })
  await savedWindow.getByText('Sat 3 Apr, 21:30 GMT-5', { exact: true }).waitFor()
  await savedWindow.getByText('Sat 3 Apr, 21:00 GMT-6', { exact: true }).waitFor()
  await page.getByRole('button', { name: 'Edit details', exact: true }).click()
  await assertSlot('21:30 GMT-5', true)
  await page.getByRole('button', { name: '21:00', exact: true }).click()
  await assertSlot('21:30 GMT-5', true)
  await assertSlot('21:00', true)
  await page.getByRole('textbox', { name: 'Requested by', exact: true }).fill('Updated choir team')
  allowLookup = false
  const save = page.getByRole('button', { name: 'Save changes', exact: true })
  await save.click()
  await page.waitForFunction(() => document.activeElement?.id === 'venue-slots')
  await page.getByRole('button', { name: '21:00, unavailable', exact: true }).waitFor()
  if (await page.getByRole('button', { name: 'Load latest details', exact: true }).count()) throw new Error('Slot conflict forced a tracking record reload')
  await assertSlot('21:30 GMT-6', false)
  await page.getByRole('button', { name: '21:30 GMT-6', exact: true }).click()
  await save.click()
  await page.getByRole('button', { name: 'Edit details', exact: true }).waitFor()
  if (JSON.stringify(patches[0].data.slotStarts) !== JSON.stringify([earlier, adjacent])) throw new Error('Selecting adjacent time shifted the original slot')
  if (patches[1].updatedAt !== updatedAt || patches[1].data.requestedBy !== 'Updated choir team' || patches[1].data.slotStarts[0] !== later) throw new Error('Slot conflict recovery dropped unrelated data or retried the wrong slot')
  if (failures.length) throw new Error(JSON.stringify(failures))
  return { passed: ['availability retry from restored review', 'offset-labelled repeated choices', 'submit conflict routes and focuses replacement', 'retired venue and event recovery', 'occupied and retired review replays a durable submission', 'tracking own offset-format slot extends correctly', 'tracking changes slot without record reload'] }
}
