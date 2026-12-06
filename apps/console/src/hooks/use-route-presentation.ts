import { useEffect, useRef } from 'react'
import { useLocation, useNavigationType } from 'react-router-dom'
import { formatDocumentTitle, getRouteTitle } from '@/lib/route-titles'

type NavigationFocusState = { focusMain?: boolean } | null

const headingWaitMs = 5000

function readHeading(): HTMLElement | null {
  return document.querySelector<HTMLElement>('h1')
}

function readRecordTitle(heading: HTMLElement | null): string {
  return (heading?.getAttribute('aria-label') ?? heading?.textContent ?? '').trim()
}

/**
 * Names each route in the document title ("Requests · MOC Console") and moves focus
 * to the page heading when the pathname changes. Search-parameter changes such as
 * `?selected=` or filters keep the title and focus where they are, unless the caller
 * requests focus for a same-path destination. Redirects are left alone.
 */
export function useRoutePresentation(): void {
  const location = useLocation()
  const navigationType = useNavigationType()
  const previousPathname = useRef<string | null>(null)
  const { pathname } = location
  const state = location.state as NavigationFocusState

  useEffect(() => {
    const isFirstRoute = previousPathname.current === null
    const pathnameChanged = previousPathname.current !== pathname
    previousPathname.current = pathname
    const route = getRouteTitle(pathname)
    let needsHeadingFocus = pathnameChanged && !isFirstRoute && navigationType !== 'REPLACE'
    let needsMainFallback = !pathnameChanged && !isFirstRoute && navigationType !== 'REPLACE' && Boolean(state?.focusMain)

    function sync(): void {
      const heading = readHeading()
      const recordTitle = route.usesRecordTitle ? readRecordTitle(heading) : ''
      document.title = formatDocumentTitle(recordTitle || route.title)
      if (needsHeadingFocus && heading) {
        needsHeadingFocus = false
        if (!heading.hasAttribute('tabindex')) heading.tabIndex = -1
        heading.focus({ preventScroll: true })
      }
      if (needsMainFallback) {
        const main = document.getElementById('main-content')
        if (main) {
          needsMainFallback = false
          main.focus({ preventScroll: true })
        }
      }
    }

    sync()
    if (!route.usesRecordTitle && !needsHeadingFocus) return

    // The heading appears after the lazy screen or record has loaded, so keep watching briefly.
    const observer = new MutationObserver(sync)
    observer.observe(document.body, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ['aria-label'] })
    const stopWaiting = needsHeadingFocus && !route.usesRecordTitle ? window.setTimeout(() => observer.disconnect(), headingWaitMs) : undefined
    return () => {
      observer.disconnect()
      window.clearTimeout(stopWaiting)
    }
  }, [navigationType, pathname, state])
}
