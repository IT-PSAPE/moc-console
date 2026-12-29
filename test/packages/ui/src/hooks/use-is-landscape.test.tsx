import { renderToString } from 'react-dom/server'
import { afterEach, expect, test, vi } from 'vitest'

afterEach(() => {
  vi.unstubAllGlobals()
  vi.resetModules()
  vi.doUnmock('react')
})

test('reads the media query, never the window size, which would force a layout while a sheet is being released', async () => {
  const innerWidth = vi.fn(() => 390)
  const query = { matches: true, addEventListener: vi.fn(), removeEventListener: vi.fn() }
  const matchMedia = vi.fn(() => query)
  vi.stubGlobal('window', Object.defineProperty({ matchMedia }, 'innerWidth', { get: innerWidth }))
  vi.doMock('react', async importActual => ({
    ...await importActual<typeof import('react')>(),
    useSyncExternalStore: (subscribe: (callback: () => void) => () => void, getSnapshot: () => boolean) => {
      subscribe(vi.fn())()
      return getSnapshot()
    },
  }))
  const { useIsLandscape } = await import('@moc/ui/hooks/use-is-landscape')

  function Probe() { return <>{String(useIsLandscape())}</> }

  expect(renderToString(<Probe />)).toBe('true')
  query.matches = false
  expect(renderToString(<Probe />)).toBe('false')
  expect(innerWidth).not.toHaveBeenCalled()
  expect(matchMedia).toHaveBeenCalledOnce()
  expect(query.removeEventListener).toHaveBeenCalledTimes(2)
})
