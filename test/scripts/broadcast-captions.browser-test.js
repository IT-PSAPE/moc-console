async (initialPage) => {
  const origin = new URL(initialPage.url()).origin
  if (!/^http:\/\/127\.0\.0\.1:\d+$/.test(origin)) throw new Error('Use an isolated loopback preview.')
  const context = await initialPage.context().browser().newContext({ hasTouch: true, isMobile: true })
  const page = await context.newPage()

  const id = '00000000-0000-4000-8000-000000000012'
  const stamp = '2026-11-18T00:00:00Z'
  const makeCaptions = name => ({ storagePath: `${name}.vtt`, publicUrl: `/fixture/captions/${name}.vtt` })
  const items = ['Opening video', 'Second video', 'Video without captions'].map((title, sortOrder) => ({
    id: String(sortOrder), broadcastId: id, title, sortOrder,
    storageBucket: 'broadcast-media', storagePath: `${sortOrder}.webm`,
    publicUrl: `/fixture/captions/${sortOrder}.webm`, mimeType: 'video/webm',
    fileSizeBytes: 1896, durationSeconds: 20, createdAt: stamp,
    ...(sortOrder < 2 ? { captions: makeCaptions(sortOrder) } : {}),
  }))
  const broadcast = {
    id, workspaceId: id, createdBy: id, title: 'Video service', description: '',
    slug: 'video-service', kind: 'video', createdAt: stamp, updatedAt: stamp, items, revision: '7',
  }

  const pageErrors = []
  const captionRequests = []
  const mediaRequests = []
  const heldOpeningRetry = Promise.withResolvers()
  const heldIdleFailure = Promise.withResolvers()
  const heldSupersededFailure = Promise.withResolvers()
  const failedResponse = { status: 503, body: 'Temporarily unavailable' }
  const cues = {
    '/fixture/captions/0.vtt': 'Opening caption recovered',
    '/fixture/captions/1.vtt': 'Second caption recovered',
    '/fixture/captions/replacement.vtt': 'Replacement caption',
  }

  page.on('pageerror', error => pageErrors.push(error.message))
  await page.route('**/api/**', async route => {
    if (new URL(route.request().url()).pathname.endsWith('/events')) return route.fulfill({ status: 204 })
    return route.fulfill({ json: broadcast })
  })
  await page.route('**/fixture/captions/*.webm', async route => {
    const path = new URL(route.request().url()).pathname
    mediaRequests.push(path)
    if (path.endsWith('/blocked.webm')) return route.fulfill(failedResponse)
    return route.fulfill({ path: 'test/fixtures/broadcast/caption-track.webm', contentType: 'video/webm' })
  })
  await page.route(/\/fixture\/captions\/[^/]+\.vtt(?:\?|$)/, async route => {
    const url = new URL(route.request().url())
    const previous = captionRequests.filter(request => request.pathname === url.pathname).length
    captionRequests.push(url)
    if (url.pathname.endsWith('/0.vtt')) {
      if (previous === 0) return route.fulfill(failedResponse)
      await heldOpeningRetry.promise
    }
    if (url.pathname.endsWith('/1.vtt') && previous === 0) {
      await heldIdleFailure.promise
      return route.fulfill(failedResponse)
    }
    if (url.pathname.endsWith('/superseded.vtt')) {
      await heldSupersededFailure.promise
      try {
        return await route.fulfill(failedResponse)
      } catch (error) {
        // Removing an in-flight <track> may abort its request.
        if (!String(error).includes('Invalid InterceptionId')) throw error
        return
      }
    }
    const cue = cues[url.pathname]
    if (!cue) throw new Error(`Missing caption fixture for ${url.pathname}`)
    return route.fulfill({ contentType: 'text/vtt', body: `WEBVTT\n\n00:00:00.000 --> 00:00:19.000\n${cue}\n` })
  })

  const captions = page.getByRole('button', { name: 'Captions', exact: true })
  const retry = page.getByRole('button', { name: 'Retry captions', exact: true })
  const failed = page.getByText('Captions couldn’t load', { exact: true })
  const pending = page.getByText('Loading captions…', { exact: true })
  const play = page.getByRole('button', { name: 'Play', exact: true })
  const pause = page.getByRole('button', { name: 'Pause', exact: true })
  const next = page.getByRole('button', { name: 'Next item', exact: true })
  const activeVideo = page.locator('video[aria-hidden="false"]')
  const enterFullscreen = page.getByRole('button', { name: 'Enter fullscreen', exact: true })
  const exitFullscreen = page.getByRole('button', { name: 'Exit fullscreen', exact: true })
  const fullscreenLayouts = []

  async function waitForCue(text) {
    await page.waitForFunction(cue => {
      const track = document.querySelector('video[aria-hidden="false"] > track')
      return track?.readyState === HTMLTrackElement.LOADED && track.track.mode === 'showing'
        && Array.from(track.track.activeCues ?? []).some(active => active.text === cue)
    }, text)
  }

  async function checkLayout() {
    const fits = await page.evaluate(() => {
      const main = document.querySelector('main')
      return document.documentElement.scrollWidth <= innerWidth && main.scrollWidth <= main.clientWidth
    })
    if (!fits) throw new Error('Broadcast caption recovery overflows horizontally')
  }

  async function tapCenter(control) {
    await control.scrollIntoViewIfNeeded()
    const { x, y, width, height } = await control.boundingBox()
    await page.touchscreen.tap(x + width / 2, y + height / 2)
  }

  async function checkFullscreenControls(width, playlistOpen) {
    // Pressed buttons spring back to full size, and controls fade in, before they are measured.
    await page.evaluate(() => Promise.allSettled(document.getAnimations()
      .filter(animation => animation.effect?.getComputedTiming().endTime !== Infinity).map(animation => animation.finished)))
    const controls = await page.evaluate(() =>
      [...document.fullscreenElement.querySelectorAll('section[aria-label="Player controls"] button')].map(button => {
        const { x, y, width, height } = button.getBoundingClientRect()
        const hit = document.elementFromPoint(x + width / 2, y + height / 2)?.closest('button') === button
        return { label: button.getAttribute('aria-label') ?? button.textContent, x, y, width, height, hit }
      }))
    const overlapping = controls.some((a, i) => controls.slice(i + 1).some(b =>
      a.x < b.x + b.width && a.x + a.width > b.x && a.y < b.y + b.height && a.y + a.height > b.y))
    const transport = controls.filter(control => ['Captions', 'Previous item', 'Play', 'Pause', 'Next item', 'Exit fullscreen'].includes(control.label))
    if (overlapping || controls.some(control => control.width < 44 || control.height < 44)
      || transport.length !== 5 || transport.some(control => !control.hit)) {
      throw new Error(`Fullscreen controls overlap, are too small, or miss hit testing at ${width}px: ${JSON.stringify(controls)}`)
    }
    const next = controls.find(control => control.label === 'Next item')
    const exit = controls.find(control => control.label === 'Exit fullscreen')
    fullscreenLayouts.push({ width, playlistOpen, nextExitGap: exit.x - next.x - next.width })
  }

  try {
    await page.setViewportSize({ width: 390, height: 844 })
    await page.goto(origin + '/video-service')
    await play.click()
    await captions.press('Enter')
    await failed.waitFor()
    await page.waitForFunction(() => {
      const video = document.querySelector('video[aria-hidden="false"]')
      const track = video?.querySelector('track')
      return video && !video.paused && video.currentTime > 0.25
        && track?.readyState === HTMLTrackElement.ERROR && track.track.mode === 'disabled'
    })
    if (!await captions.getAttribute('aria-describedby')) throw new Error('The caption toggle must describe the failure')
    await checkLayout()
    await page.screenshot({ path: 'output/playwright/broadcast-captions-failed-phone.png' })

    await captions.press('Enter')
    await failed.waitFor({ state: 'hidden' })
    if (await captions.getAttribute('aria-pressed') !== 'false') throw new Error('Captions must still toggle off after a failed track')
    await captions.press('Enter')
    await failed.waitFor()

    const before = await activeVideo.elementHandle()
    const timeBeforeRetry = await before.evaluate(video => video.currentTime)
    const mediaCount = mediaRequests.length
    const secondRequest = page.waitForRequest(request => request.url().includes('/0.vtt?caption-retry='))
    await retry.press('Enter')
    await Promise.all([secondRequest, pending.waitFor()])
    if (!await retry.isDisabled() || !await captions.evaluate(button => button === document.activeElement)) {
      throw new Error('Caption retry must prevent a duplicate attempt and preserve keyboard focus in the transport')
    }
    await page.waitForFunction(({ video, time }) => video.isConnected && !video.paused && video.currentTime > time + 0.15,
      { video: before, time: timeBeforeRetry })
    heldOpeningRetry.resolve()
    await waitForCue(cues['/fixture/captions/0.vtt'])
    await retry.waitFor({ state: 'hidden' })
    if (mediaRequests.length !== mediaCount || !await before.evaluate(video => !video.paused)) {
      throw new Error('Retrying captions restarted or paused the video')
    }
    if (captionRequests.filter(url => url.pathname.endsWith('/0.vtt')).length !== 2) {
      throw new Error('One caption retry must make a single fresh request')
    }
    await page.screenshot({ path: 'output/playwright/broadcast-captions-recovered-phone.png' })

    heldIdleFailure.resolve()
    await page.waitForFunction(() => {
      const track = document.querySelector('video[aria-hidden="true"] > track')
      return track?.readyState === HTMLTrackElement.ERROR && track.track.mode === 'disabled'
    })
    if (await failed.count()) throw new Error('A failing preload disturbed the active caption controls')
    await next.click()
    await page.getByRole('heading', { name: 'Second video', exact: true }).waitFor()
    await failed.waitFor()
    if (await captions.getAttribute('aria-pressed') !== 'true') throw new Error('The caption preference was lost after deck promotion')

    await page.setViewportSize({ width: 820, height: 720 })
    await enterFullscreen.click()
    await page.waitForFunction(() => document.fullscreenElement?.tagName === 'MAIN')
    if (!await retry.evaluate(button => document.fullscreenElement.contains(button))) throw new Error('Caption retry must be inside fullscreen')
    await checkLayout()
    await page.screenshot({ path: 'output/playwright/broadcast-captions-failed-fullscreen.png' })
    await retry.press('Enter')
    await waitForCue(cues['/fixture/captions/1.vtt'])
    await failed.waitFor({ state: 'hidden' })
    await exitFullscreen.click()
    await page.waitForFunction(() => !document.fullscreenElement)

    await next.click()
    await page.getByRole('heading', { name: 'Video without captions', exact: true }).waitFor()
    if (await captions.count() || await retry.count() || await activeVideo.locator('track').count()) {
      throw new Error('Items without captions must play without caption controls')
    }
    await pause.click()

    const staleRequest = page.waitForRequest('**/fixture/captions/superseded.vtt')
    broadcast.items = [{ ...items[0], captions: makeCaptions('superseded') }, ...items.slice(1)]
    await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')))
    await staleRequest
    await next.click()
    await page.getByRole('heading', { name: 'Opening video', exact: true }).waitFor()
    if (await captions.getAttribute('aria-pressed') !== 'true') throw new Error('The caption preference was lost across an uncaptioned item')

    broadcast.items = [{ ...items[0], captions: makeCaptions('replacement') }, ...items.slice(1)]
    await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')))
    await page.waitForFunction(() => {
      const track = document.querySelector('video[aria-hidden="false"] > track')
      return track?.src.endsWith('/replacement.vtt') && track.readyState === HTMLTrackElement.LOADED
    })
    heldSupersededFailure.resolve()
    await play.click()
    await waitForCue(cues['/fixture/captions/replacement.vtt'])
    if (await retry.count() || await page.getByText('Playback needs attention', { exact: true }).count() || pageErrors.length) {
      throw new Error(`Caption failures escaped the current track attempt. ${pageErrors.join(', ')}`)
    }

    const blockedVideo = { ...items[2], id: 'blocked', title: 'Unavailable video', publicUrl: '/fixture/captions/blocked.webm' }
    broadcast.items = [broadcast.items[0], { ...blockedVideo, sortOrder: 1 }, { ...items[1], sortOrder: 2 }]
    await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')))
    await page.waitForFunction(() => document.querySelector('video[aria-hidden="true"]')?.error)
    await enterFullscreen.click()
    await page.waitForFunction(() => document.fullscreenElement?.tagName === 'MAIN')
    await activeVideo.evaluate(video => { video.playbackRate = 16 })
    await page.getByRole('heading', { name: 'Second video', exact: true }).waitFor()
    await waitForCue(cues['/fixture/captions/1.vtt'])
    if (await captions.getAttribute('aria-pressed') !== 'true'
      || !await activeVideo.evaluate(video => !video.paused && document.fullscreenElement?.contains(video))
      || await page.getByText('Playback needs attention', { exact: true }).count() || pageErrors.length) {
      throw new Error('Natural recovery lost the caption preference, playback or fullscreen')
    }
    await checkLayout()
    await page.screenshot({ path: 'output/playwright/broadcast-continuity-captioned-fullscreen.png' })
    await exitFullscreen.click()
    await page.waitForFunction(() => !document.fullscreenElement)

    broadcast.items = items
    for (const width of [480, 568]) {
      await page.setViewportSize({ width, height: 320 })
      await page.goto(origin + '/video-service')
      await captions.tap()
      await play.tap()
      await waitForCue(cues['/fixture/captions/0.vtt'])
      await enterFullscreen.tap()
      await exitFullscreen.waitFor()
      await checkLayout()
      await checkFullscreenControls(width, false)
      await tapCenter(next)
      await page.getByRole('heading', { name: 'Second video', exact: true }).waitFor()
      await waitForCue(cues['/fixture/captions/1.vtt'])
      await exitFullscreen.waitFor()
      await page.screenshot({ path: `output/playwright/broadcast-video-touch-${width}-fullscreen.png` })

      const playlist = page.getByRole('button', { name: 'Playlist', exact: true })
      await playlist.tap()
      const queue = page.getByRole('complementary', { name: 'Broadcast queue' })
      await queue.getByRole('button', { name: 'Second video', exact: true }).waitFor()
      const videoBounds = await activeVideo.boundingBox()
      const queueBounds = await queue.boundingBox()
      if (videoBounds.y + videoBounds.height > queueBounds.y + 1) {
        throw new Error('The open playlist clips the video and its caption area')
      }
      await checkLayout()
      await checkFullscreenControls(width, true)
      await page.screenshot({ path: `output/playwright/broadcast-video-touch-${width}-playlist.png` })
      await tapCenter(page.getByRole('button', { name: 'Mute', exact: true }))
      await page.getByRole('button', { name: 'Unmute', exact: true }).waitFor()
      await tapCenter(exitFullscreen)
      await page.waitForFunction(() => !document.fullscreenElement)
      await enterFullscreen.and(page.locator(':focus')).waitFor()
      if (await playlist.isVisible() || await captions.getAttribute('aria-pressed') !== 'true') {
        throw new Error('Exiting fullscreen must close the fullscreen playlist and keep captions enabled')
      }
    }

    await page.evaluate(() => {
      document.querySelector('main').requestFullscreen = () => Promise.reject(new Error('Fullscreen unavailable'))
    })
    await enterFullscreen.tap()
    await page.waitForTimeout(300)
    if (await page.evaluate(() => document.fullscreenElement !== null)) throw new Error('A rejected fullscreen request entered fullscreen')
    if (await page.getByText('Playback needs attention', { exact: true }).count() || await page.getByText('Fullscreen is not available in this browser.').count()) {
      throw new Error('A rejected fullscreen request must not be reported as a playback error')
    }
    if (!await page.getByRole('button', { name: 'Pause', exact: true }).isVisible()) throw new Error('A rejected fullscreen request interrupted playback')
    if (pageErrors.length) throw new Error(pageErrors.join(', '))
  } finally {
    heldOpeningRetry.resolve()
    heldIdleFailure.resolve()
    heldSupersededFailure.resolve()
    await context.close()
  }

  return { passed: ['503 to timed cue on retry', 'continuous video playback', 'inactive deck failure isolation', 'caption choice across promotions', 'tablet fullscreen retry', 'optional captions', 'superseded caption URL isolation', 'natural recovery keeps captions and fullscreen', 'native fullscreen keeps separate Next and Exit touch targets', 'fullscreen rejection leaves playback untouched'], fullscreenLayouts }
}
