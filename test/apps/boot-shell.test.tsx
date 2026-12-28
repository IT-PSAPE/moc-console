import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import type { ReactElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, test } from 'vitest'
import { ConsoleBootScreen } from '../../apps/console/src/components/feedback/console-boot-screen'
import { RequestBootScreen } from '../../apps/request/src/screens/request-boot-screen'
import { BroadcastBootScreen } from '../../apps/broadcast/src/screens/broadcast-boot-screen'

const root = resolve(import.meta.dirname, '../..')
const bootScreens: Array<[string, ReactElement]> = [
  ['console', <ConsoleBootScreen />],
  ['request', <RequestBootScreen />],
  ['broadcast', <BroadcastBootScreen />],
]

function readIndex(application: string): string {
  return readFileSync(resolve(root, 'apps', application, 'index.html'), 'utf8')
}

describe('boot shell', () => {
  test.each(bootScreens)('%s shows its React boot screen before the script loads', (application, bootScreen) => {
    const expected = renderToStaticMarkup(bootScreen).replace(/<link[^>]*\/>/g, '')
    const shell = readIndex(application).match(/<div id="root">(.*)<\/div>/)?.[1]

    expect(shell?.replaceAll(' />', '/>')).toBe(expected)
  })

  test.each(bootScreens)('%s makes no third-party request for its stylesheet or fonts', (application) => {
    const policies = readFileSync(resolve(root, 'apps', application, 'vercel.json'), 'utf8')
    const styles = readFileSync(resolve(root, 'packages/ui/src/index.css'), 'utf8') + readFileSync(resolve(root, 'packages/ui/src/fonts.css'), 'utf8')

    expect(policies).not.toMatch(/fonts\.(?:googleapis|gstatic)\.com/)
    expect(styles).not.toMatch(/url\(["']?https?:/)
    expect(readIndex(application)).toContain('fonts/dm-sans-latin.woff2" as="font"')
  })
})
