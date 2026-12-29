async (page) => {
  const origin = new URL(page.url()).origin
  if (!/^http:\/\/127\.0\.0\.1:\d+$/.test(origin)) throw new Error('Use an isolated loopback preview.')

  const sampleRate = 8000
  function makeWave(seconds) {
    const wave = Buffer.alloc(44 + sampleRate * 2 * seconds)
    wave.write('RIFF', 0)
    wave.writeUInt32LE(wave.length - 8, 4)
    wave.write('WAVEfmt ', 8)
    wave.writeUInt32LE(16, 16)
    wave.writeUInt16LE(1, 20)
    wave.writeUInt16LE(1, 22)
    wave.writeUInt32LE(sampleRate, 24)
    wave.writeUInt32LE(sampleRate * 2, 28)
    wave.writeUInt16LE(2, 32)
    wave.writeUInt16LE(16, 34)
    wave.write('data', 36)
    wave.writeUInt32LE(wave.length - 44, 40)
    return wave
  }
  const wave = makeWave(20)
  const shortWave = makeWave(1.25)

  const picture = Buffer.from(await page.evaluate(() => {
    const canvas = document.createElement('canvas')
    canvas.width = 32
    canvas.height = 32
    const context = canvas.getContext('2d')
    context.fillStyle = '#c90061'
    context.fillRect(0, 0, 32, 32)
    return canvas.toDataURL('image/png').split(',')[1]
  }), 'base64')
  const pictureBody = Buffer.concat([Buffer.from([1]), Buffer.from('image/png\0'), Buffer.from([3, 0xff, 0xfe, 0, 0]), picture])
  const pictureFrame = Buffer.alloc(10)
  pictureFrame.write('APIC', 0)
  pictureFrame.writeUInt32BE(pictureBody.length, 4)
  const tagSize = pictureFrame.length + pictureBody.length
  const tagHeader = Buffer.from([73, 68, 51, 3, 0, 0, (tagSize >> 21) & 127, (tagSize >> 14) & 127, (tagSize >> 7) & 127, tagSize & 127])
  const tagRange = Buffer.alloc(8192)
  Buffer.concat([tagHeader, pictureFrame, pictureBody]).copy(tagRange)

  const id = '00000000-0000-4000-8000-000000000002'
  const stamp = '2026-11-18T00:00:00Z'
  const items = ['Opening music', 'Closing music'].map((title, sortOrder) => ({
    id: String(sortOrder), broadcastId: id, title, sortOrder,
    storageBucket: 'broadcast-media', storagePath: sortOrder + '.wav',
    publicUrl: '/fixture/' + sortOrder + '.wav', mimeType: 'audio/wav',
    fileSizeBytes: wave.length, durationSeconds: 20, createdAt: stamp,
  }))
  const broadcast = {
    id, workspaceId: id, createdBy: id, title: 'Service playlist', description: '',
    slug: 'service-playlist', kind: 'audio', createdAt: stamp, updatedAt: stamp, items, revision: '7',
  }
  let published = true
  let slugUnavailable = false
  let allowSlugRead = Promise.resolve()
  let slugReads = 0
  let idReads = 0
  let captureIdRead
  let captureStream
  const unexpected = []
  const pageErrors = []
  page.on('pageerror', error => pageErrors.push(error.message))
  await page.route('**/api/**', async route => {
    const request = route.request()
    const path = new URL(request.url()).pathname
    if (path.endsWith('/events')) return captureStream ? captureStream(route) : route.fulfill({ status: 204 })
    if (path.startsWith('/api/storage/broadcast-media/')) {
      if (request.headers().range === 'bytes=0-8191') {
        return route.fulfill({ status: 206, headers: { 'Content-Range': 'bytes 0-8191/' + wave.length }, body: tagRange })
      }
      return route.fulfill({ contentType: 'audio/wav', body: wave })
    }
    if (request.method() === 'POST') {
      const operation = request.postDataJSON()?.operation
      if (operation === 'getPublicBySlug') {
        slugReads += 1
        await allowSlugRead
        if (slugUnavailable) return route.fulfill({ status: 503, json: { error: { message: 'Broadcast connection unavailable' } } })
        return route.fulfill({ json: published ? broadcast : null })
      }
      if (operation === 'getPublicById') {
        idReads += 1
        const snapshot = structuredClone(broadcast)
        await captureIdRead?.()
        return route.fulfill({ json: snapshot })
      }
    }
    unexpected.push(path)
    return route.fulfill({ status: 404, json: { error: 'Fixture missing' } })
  })

  let releaseOpening
  let openingResponse = new Promise(resolve => { releaseOpening = resolve })
  let testRecovery = false
  let recoveryRequests = 0
  await page.route('**/fixture/*.wav', async route => {
    if (route.request().url().endsWith('/0.wav')) {
      if (testRecovery) {
        recoveryRequests += 1
        if (recoveryRequests === 1) return route.fulfill({ status: 503, body: 'Temporarily unavailable' })
      } else {
        await openingResponse
      }
    }
    await route.fulfill({ contentType: 'audio/wav', body: wave })
  })

  await page.addInitScript(() => {
    const play = HTMLMediaElement.prototype.play
    const createUrl = URL.createObjectURL
    const revokeUrl = URL.revokeObjectURL
    window.canceledPlays = 0
    window.artworkCreated = []
    window.artworkRevoked = []
    window.artworkRevokedWhileDisplayed = []
    URL.createObjectURL = function (blob) {
      const url = createUrl.call(URL, blob)
      window.artworkCreated.push(url)
      return url
    }
    URL.revokeObjectURL = function (url) {
      if ([...document.images].some(image => image.src === url)) window.artworkRevokedWhileDisplayed.push(url)
      window.artworkRevoked.push(url)
      revokeUrl.call(URL, url)
    }
    HTMLMediaElement.prototype.play = function () {
      return play.call(this).catch(error => {
        if (error.name === 'AbortError') window.canceledPlays += 1
        throw error
      })
    }
  })

  async function loadBufferingPlayer() {
    const opening = page.waitForRequest('**/fixture/0.wav')
    await page.goto(origin + '/service-playlist', { waitUntil: 'domcontentloaded' })
    await opening
    await page.waitForFunction(() => document.querySelectorAll('audio')[1]?.readyState >= 2)
    await page.getByRole('button', { name: 'Play', exact: true }).press('Enter')
    await page.getByRole('button', { name: 'Pause', exact: true }).waitFor()
  }

  async function waitForCanceledPlayback() {
    await page.waitForFunction(() => window.canceledPlays > 0)
    if (await page.getByText('Playback needs attention', { exact: true }).count()) {
      throw new Error('An intentionally canceled play attempt reported a playback error')
    }
  }

  await page.setViewportSize({ width: 390, height: 844 })
  await loadBufferingPlayer()
  await page.getByRole('button', { name: 'Pause', exact: true }).press('Enter')
  await waitForCanceledPlayback()
  await page.getByRole('button', { name: 'Play', exact: true }).waitFor()
  releaseOpening()
  await page.waitForFunction(() => document.querySelector('audio')?.readyState >= 2)

  openingResponse = new Promise(resolve => { releaseOpening = resolve })
  try {
    await loadBufferingPlayer()
    await page.getByRole('button', { name: 'Next item', exact: true }).press('Enter')
    await page.getByRole('heading', { name: 'Closing music', exact: true }).waitFor()
    await waitForCanceledPlayback()
    await page.waitForFunction(() => {
      const closing = [...document.querySelectorAll('audio')].find(audio => audio.src.endsWith('/1.wav'))
      return closing && !closing.paused && closing.currentTime > 0
    })
    if (await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)) {
      throw new Error('Broadcast player overflows horizontally on a phone')
    }
    await page.screenshot({ path: 'output/playwright/broadcast-audio-phone.png' })
  } finally {
    releaseOpening()
  }

  testRecovery = true
  await page.goto(origin + '/service-playlist')
  await page.waitForFunction(() => Boolean(document.querySelectorAll('audio')[0]?.error))
  if (recoveryRequests !== 1) throw new Error('The recovery fixture must first fail one media request')
  await page.getByRole('button', { name: 'Play', exact: true }).press('Enter')
  await page.waitForFunction(() => {
    const audio = document.querySelectorAll('audio')[0]
    return audio && !audio.paused && !audio.error && audio.currentTime > 0.2
  })
  if (recoveryRequests !== 2) throw new Error('Play must request the failed source again')
  await page.screenshot({ path: 'output/playwright/broadcast-media-recovery-phone.png' })

  // First play, queue taps, hardware pause and the Media Session mirror.
  await page.goto(origin + '/service-playlist')
  await page.getByText('Ready', { exact: true }).waitFor()
  if (await page.getByText('Now playing', { exact: true }).count()) throw new Error('Nothing may claim Now playing before playback starts')
  if (await page.getByRole('button', { name: 'Enter fullscreen' }).count()) throw new Error('Audio broadcasts must not offer fullscreen')
  await page.getByRole('button', { name: 'Closing music', exact: true }).click()
  await page.getByRole('heading', { name: 'Closing music', exact: true }).waitFor()
  await page.getByRole('button', { name: 'Pause', exact: true }).waitFor()
  await page.getByText('Now playing', { exact: true }).waitFor()
  await page.waitForFunction(() => [...document.querySelectorAll('audio')].some(audio => audio.src.endsWith('/1.wav') && !audio.paused && audio.currentTime > 0.1))
  const sessionTitle = await page.evaluate(() => navigator.mediaSession?.metadata?.title ?? null)
  if (sessionTitle !== 'Closing music') throw new Error('Media Session metadata must follow the current item: ' + sessionTitle)
  await page.evaluate(() => [...document.querySelectorAll('audio')].forEach(audio => audio.pause()))
  await page.getByRole('button', { name: 'Play', exact: true }).waitFor()
  if (await page.evaluate(() => navigator.mediaSession?.playbackState) !== 'paused') throw new Error('Media Session must report paused')
  await page.keyboard.press('Space')
  await page.getByRole('button', { name: 'Pause', exact: true }).waitFor()
  await page.keyboard.press('k')
  await page.getByRole('button', { name: 'Play', exact: true }).waitFor()

  const continuityItems = ['Continuity opener', 'Blocked recording', 'Ready recording'].map((title, index) => ({
    ...items[0],
    id: 'continuity-' + index,
    title,
    sortOrder: index,
    publicUrl: '/fixture/continuity/' + index + '.wav',
    storagePath: 'continuity/' + index + '.wav',
    fileSizeBytes: index === 0 ? shortWave.length : wave.length,
    durationSeconds: index === 0 ? 1.25 : 20,
  }))
  const continuityRequests = []
  let allUnavailable = false
  let heldMiddle
  await page.route('**/fixture/continuity/*.wav', async route => {
    const source = new URL(route.request().url()).pathname.split('/').at(-1)
    continuityRequests.push(source)
    if (source === '1.wav') await heldMiddle?.promise
    if (source === '1.wav' || allUnavailable) return route.fulfill({ status: 503, body: 'Unavailable' })
    return route.fulfill({ contentType: 'audio/wav', body: source === '0.wav' ? shortWave : wave })
  })
  const play = page.getByRole('button', { name: 'Play', exact: true })
  const pause = page.getByRole('button', { name: 'Pause', exact: true })
  const next = page.getByRole('button', { name: 'Next item', exact: true })
  const playbackWarning = page.getByText('Playback needs attention', { exact: true })
  const blockedHeading = page.getByRole('heading', { name: 'Blocked recording', exact: true })
  const readyHeading = page.getByRole('heading', { name: 'Ready recording', exact: true })
  const continuityWidths = []
  broadcast.items = continuityItems

  async function waitForReadyRecording() {
    await readyHeading.waitFor()
    await page.waitForFunction(() => [...document.querySelectorAll('audio')].some(audio =>
      audio.src.endsWith('/continuity/2.wav') && !audio.paused && audio.currentTime > 0.1))
  }
  for (const width of [390, 1440]) {
    await page.setViewportSize({ width, height: width === 390 ? 844 : 900 })
    await page.goto(origin + '/service-playlist')
    await page.waitForFunction(() => Boolean(document.querySelectorAll('audio')[1]?.error))
    await play.press('Enter')
    await waitForReadyRecording()
    if (!await pause.isVisible() || await playbackWarning.count()) {
      throw new Error('A failed preload interrupted natural playback')
    }
    if (await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)) {
      throw new Error('Broadcast continuity overflows horizontally')
    }
    await page.screenshot({ path: `output/playwright/broadcast-continuity-${width}.png` })
    continuityWidths.push(width)
  }

  // While natural advancement is pending, the seek control still targets the
  // selected recording. Pausing cancels that automatic handoff.
  await page.setViewportSize({ width: 390, height: 844 })
  heldMiddle = Promise.withResolvers()
  try {
    await page.goto(origin + '/service-playlist', { waitUntil: 'domcontentloaded' })
    await play.press('Enter')
    await blockedHeading.waitFor()
    const seek = page.getByRole('slider', { name: 'Seek', exact: true })
    await seek.press('ArrowRight')
    if (await seek.inputValue() !== '1') throw new Error('Seek left the pending recording untouched')
    await pause.press('Enter')
    await waitForCanceledPlayback()
    const failedMiddle = page.waitForResponse(response => response.url().endsWith('/continuity/1.wav') && response.status() === 503)
    heldMiddle.resolve()
    await failedMiddle
    await page.waitForFunction(() => [...document.querySelectorAll('audio')].some(audio =>
      audio.src.endsWith('/continuity/1.wav') && audio.error && audio.paused))
    if (!await blockedHeading.isVisible() || !await play.isVisible() || await playbackWarning.count()) {
      throw new Error('A late failure overrode the intentional Pause')
    }

    await play.press('Enter')
    await playbackWarning.waitFor()
    if (!await blockedHeading.isVisible() || !await play.isVisible()) {
      throw new Error('A deliberately retried unavailable recording must stay selected')
    }
    await next.press('Enter')
    await readyHeading.waitFor()
    await play.press('Enter')
    await waitForReadyRecording()
  } finally {
    heldMiddle.resolve()
    heldMiddle = undefined
  }

  // Let the opener end once, then make the entire queue unavailable on wrap.
  await page.goto(origin + '/service-playlist')
  await play.press('Enter')
  await page.waitForFunction(() => document.querySelector('audio')?.currentTime > 0.1)
  allUnavailable = true
  const beforeFailure = continuityRequests.length
  let failedRequests
  try {
    await playbackWarning.waitFor()
    await play.waitFor()
    failedRequests = continuityRequests.slice(beforeFailure)
    await page.waitForTimeout(400) // Detect additional replays after settling.
    // The browser can request a source once on assignment and again on preload.
    const repeatedLoad = failedRequests.some(source => failedRequests.filter(request => request === source).length > 2)
    if (!failedRequests.includes('0.wav') || !failedRequests.includes('2.wav')
      || continuityRequests.length !== beforeFailure + failedRequests.length || repeatedLoad) {
      throw new Error('An unavailable queue did not settle after one pass: ' + JSON.stringify(failedRequests))
    }
    if (!await page.evaluate(() => [...document.querySelectorAll('audio')].every(audio => audio.paused))) {
      throw new Error('An unavailable queue left a deck playing')
    }
  } finally {
    allUnavailable = false
  }

  broadcast.items = items.map(item => ({ ...item, publicUrl: '/api/storage/broadcast-media/' + item.storagePath }))
  await page.goto(origin + '/service-playlist')
  await page.waitForFunction(() => {
    const covers = [...document.images].filter(image => image.src.startsWith('blob:'))
    return covers.length === 3 && covers.every(image => image.complete && image.naturalWidth === 32)
  })
  await page.getByRole('button', { name: 'Play', exact: true }).press('Enter')
  await page.waitForFunction(() => [...document.querySelectorAll('audio')].some(audio => !audio.paused && audio.currentTime > 0.1))
  const openingCover = await page.getByRole('img', { name: 'Cover art for Opening music', exact: true }).getAttribute('src')
  broadcast.items = broadcast.items.slice(1)
  await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')))
  await page.waitForFunction(() => document.querySelectorAll('li').length === 1)
  if (await page.getByRole('img', { name: 'Cover art for Opening music', exact: true }).getAttribute('src') !== openingCover) {
    throw new Error('Removing a currently playing track discarded its artwork before it finished')
  }
  await page.getByRole('button', { name: 'Next item', exact: true }).press('Enter')
  await page.getByRole('heading', { name: 'Closing music', exact: true }).waitFor()
  await page.waitForFunction(url => window.artworkRevoked.includes(url), openingCover)
  await page.screenshot({ path: 'output/playwright/broadcast-artwork-phone.png' })
  broadcast.items = []
  await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')))
  await page.getByRole('heading', { name: 'Nothing is queued yet', exact: true }).waitFor()
  await page.waitForFunction(() => window.artworkRevoked.length === window.artworkCreated.length)
  const artworkLifetime = await page.evaluate(() => ({
    created: window.artworkCreated.length,
    revoked: window.artworkRevoked.length,
    revokedWhileDisplayed: window.artworkRevokedWhileDisplayed.length,
  }))
  if (artworkLifetime.revokedWhileDisplayed) throw new Error('Artwork was revoked before its image refs were released')

  async function showPage() {
    await page.evaluate(() => {
      for (let event = 0; event < 3; event += 1) document.dispatchEvent(new Event('visibilitychange'))
    })
  }

  await page.setViewportSize({ width: 320, height: 568 })
  broadcast.items = items
  slugUnavailable = true
  const broadcastLink = origin + '/service-playlist'
  await page.goto(broadcastLink)
  const unavailable = page.getByRole('heading', { name: 'Broadcast unavailable', level: 1 })
  const retry = page.getByRole('button', { name: 'Try again', exact: true })
  const focused = page.locator(':focus')
  await unavailable.waitFor()
  await page.keyboard.press('Tab')
  await page.keyboard.press('Tab')
  await retry.and(focused).waitFor()
  // The screen rises into place, and a pressed button springs back, before it is measured.
  const settleMotion = () => page.evaluate(() => Promise.allSettled(document.getAnimations()
    .filter(animation => animation.effect?.getComputedTiming().endTime !== Infinity).map(animation => animation.finished)))
  await settleMotion()
  const retryBounds = await retry.boundingBox()
  const heldRetry = Promise.withResolvers()
  allowSlugRead = heldRetry.promise
  try {
    await page.keyboard.press('Enter')
    const pending = page.getByRole('button', { name: 'Retrying…', exact: true })
    await pending.and(focused).waitFor()
    await settleMotion()
    const pendingBounds = await pending.boundingBox()
    const shifted = ['x', 'y', 'width', 'height'].some(property => Math.abs(retryBounds[property] - pendingBounds[property]) > 1)
    if (!await unavailable.isVisible() || !await pending.isDisabled() || await pending.getAttribute('aria-busy') !== 'true'
      || shifted) {
      throw new Error('Broadcast retry must retain focus, feedback and button geometry while pending: ' + JSON.stringify({ retryBounds, pendingBounds, disabled: await pending.isDisabled(), busy: await pending.getAttribute('aria-busy') }))
    }
    await page.screenshot({ path: 'output/playwright/broadcast-retrying-320.png' })
  } finally {
    heldRetry.resolve()
  }
  await retry.and(focused).waitFor()
  slugUnavailable = false
  await page.keyboard.press('Enter')
  const recoveredPlayer = page.getByRole('main', { name: 'Service playlist player', exact: true })
  await recoveredPlayer.and(focused).waitFor()
  await page.waitForFunction(() => document.querySelector('audio')?.readyState >= 2)
  await page.screenshot({ path: 'output/playwright/broadcast-recovered-320.png' })
  await page.keyboard.press('Tab')
  await page.getByRole('slider', { name: 'Seek', exact: true }).and(focused).waitFor()
  if (page.url() !== broadcastLink || !await page.evaluate(() => [...document.querySelectorAll('audio')].every(audio => audio.paused))) {
    throw new Error('Retry must recover on the same URL with the player paused')
  }

  const recoveryReceipts = []
  for (const width of [390, 1440]) {
    const recovery = width === 390 ? 'retry' : 'visibility'
    const link = origin + '/service-playlist'
    await page.setViewportSize({ width, height: width === 390 ? 844 : 900 })
    published = false
    broadcast.items = []
    broadcast.title = 'Service playlist'
    await page.goto(link)
    await page.getByRole('heading', { name: 'Broadcast not found', level: 1 }).waitFor()
    await page.screenshot({ path: `output/playwright/broadcast-missing-${width}.png` })

    const previousSlugReads = slugReads
    let releaseSlugRead
    allowSlugRead = new Promise(resolve => { releaseSlugRead = resolve })
    published = true
    try {
      if (recovery === 'retry') await retry.press('Enter')
      else await showPage()
      const pending = page.getByRole('button', { name: 'Retrying…', exact: true })
      await pending.waitFor()
      if (!await pending.isDisabled() || await pending.getAttribute('aria-busy') !== 'true') {
        throw new Error('The missing Broadcast retry must stay visibly busy until its lookup settles')
      }
    } finally {
      releaseSlugRead()
    }
    await page.getByRole('heading', { name: 'Nothing is queued yet', level: 1 }).waitFor()
    if (recovery === 'retry') {
      await page.getByRole('main', { name: 'Nothing is queued yet', exact: true }).and(focused).waitFor()
    } else if (!await page.evaluate(() => document.activeElement === document.body)) {
      throw new Error('Background recovery moved focus')
    }
    await page.getByText('When media is added, press Play to start.', { exact: true }).waitFor()
    await page.screenshot({ path: `output/playwright/broadcast-empty-${width}.png` })
    if (page.url() !== link || slugReads !== previousSlugReads + 1) {
      throw new Error('A missing Broadcast must recover on its current URL with one slug lookup')
    }

    const previousIdReads = idReads
    broadcast.items = items
    await showPage()
    const play = page.getByRole('button', { name: 'Play', exact: true })
    await play.waitFor()
    await page.waitForFunction(() => document.querySelector('audio')?.readyState >= 2)
    const isPaused = await page.evaluate(() => [...document.querySelectorAll('audio')].every(audio => audio.paused && audio.currentTime === 0))
    if (!isPaused) throw new Error('Adding media must leave newly available playback paused')
    if (width === 390) await play.click()
    else await play.press('Enter')
    await page.waitForFunction(() => {
      const audio = document.querySelector('audio')
      return audio && !audio.paused && audio.currentTime > 0.2
    })

    const activeMedia = await page.locator('audio').first().elementHandle()
    const timeBeforeRefresh = await activeMedia.evaluate(audio => audio.currentTime)
    const volume = page.getByRole('slider', { name: 'Volume', exact: true })
    await volume.focus()
    broadcast.title = 'Renamed service playlist'
    await showPage()
    await page.getByRole('main', { name: 'Renamed service playlist player' }).waitFor()
    await page.waitForFunction(({ audio, previousTime }) => {
      return audio.isConnected && !audio.paused && audio.currentTime > previousTime
    }, { audio: activeMedia, previousTime: timeBeforeRefresh })
    if (!await volume.and(focused).count()) throw new Error('A player refresh stole control focus')
    if (idReads !== previousIdReads + 2 || slugReads !== previousSlugReads + 1) {
      throw new Error('A loaded Broadcast must coalesce visible refreshes into stable ID lookups')
    }
    await page.screenshot({ path: `output/playwright/broadcast-manual-play-${width}.png` })

    await page.goto(link + '/bad/extra')
    await page.getByRole('heading', { name: 'Page not found', level: 1 }).waitFor()
    const homeLink = page.getByRole('link', { name: 'Back to home', exact: true })
    if (await homeLink.getAttribute('href') !== '/' || await page.getByRole('button', { name: 'Try again' }).count()) {
      throw new Error('Malformed Broadcast routes must offer home navigation')
    }
    if (await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)) {
      throw new Error('The malformed Broadcast route overflows horizontally')
    }
    await page.screenshot({ path: `output/playwright/broadcast-invalid-${width}.png` })
    await homeLink.click()
    await page.getByRole('heading', { name: 'Open a broadcast link', level: 1 }).waitFor()
    if (page.url() !== origin + '/' || slugReads !== previousSlugReads + 1 || idReads !== previousIdReads + 2) {
      throw new Error('The malformed route must navigate home without requesting a Broadcast')
    }
    recoveryReceipts.push({ width, recovery, slugReads: 1, idReads: 2, loadedPaused: isPaused, playedByUser: true, continuedAfterRefresh: true, malformedRouteHome: true })
  }

  const heldStream = Promise.withResolvers()
  const connected = Promise.withResolvers()
  captureStream = async route => {
    connected.resolve(new URL(route.request().url()).searchParams.get('after'))
    await heldStream.promise
    return route.fulfill({ contentType: 'text/event-stream', body: 'id: 9\nevent: changed\ndata: {"revision":"9","type":"changed"}\n\n' })
  }
  broadcast.title = 'Initial snapshot'
  broadcast.items = items
  broadcast.revision = '7'
  const priorIdReads = idReads
  await page.goto(origin + '/service-playlist', { waitUntil: 'domcontentloaded' })
  try {
    await page.getByRole('main', { name: 'Initial snapshot player' }).waitFor()
    if (await connected.promise !== '7') throw Error('The stream did not start from the fetched snapshot revision')
    await page.waitForTimeout(650)
    if (idReads !== priorIdReads) throw Error('The initial snapshot triggered a redundant by-ID request')

    const heldRead = Promise.withResolvers()
    const startedRead = Promise.withResolvers()
    captureIdRead = async () => {
      captureIdRead = undefined
      startedRead.resolve()
      await heldRead.promise
    }
    broadcast.title = 'Held snapshot'
    broadcast.revision = '8'
    await showPage()
    await startedRead.promise
    try {
      broadcast.title = 'Latest snapshot'
      broadcast.revision = '9'
      await showPage()
      heldStream.resolve()
      await page.waitForTimeout(650)
      if (idReads !== priorIdReads + 1) throw Error('The player overlapped refreshes while a snapshot was pending')
    } finally {
      heldRead.resolve()
    }
    await page.getByRole('main', { name: 'Latest snapshot player' }).waitFor()
    await page.waitForTimeout(650)
    if (idReads !== priorIdReads + 2) throw Error('Visibility and revision events did not settle with one trailing read')
  } finally {
    heldStream.resolve()
    captureStream = undefined
  }

  if (pageErrors.length || unexpected.length) throw new Error(JSON.stringify({ pageErrors, unexpected }))
  return { passed: ['pause while buffering', 'skip while buffering', 'active audio advances', 'failed media reloads on Play', 'natural advancement skips 503 preload', 'seek and pause during natural handoff', 'manual retry preserves failed recording', 'unavailable queue stops after one pass', 'active artwork survives queue removal', 'unused artwork is released', '390px reflow', 'Ready before first play, queue tap plays, OS pause and keyboard mirror', '320px 503 retry keeps feedback and restores keyboard focus', 'snapshot cursor avoids initial by-ID read', 'pending visibility and revision events share one trailing read'], continuityWidths, failedQueueRequests: failedRequests, recoveryRequests, artworkLifetime, recoveryReceipts }
}
