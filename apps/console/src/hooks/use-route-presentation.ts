import { useEffect, useLayoutEffect, useRef } from 'react'
import { useLocation, useNavigationType } from 'react-router-dom'
import { formatDocumentTitle, getRouteTitle } from '@/lib/route-titles'

type NavigationFocusState = { focusMain?: boolean; focusHeading?: boolean } | null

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
 * `?selected=` or filters keep the title and focus where they are unless navigation
 * state explicitly requests a destination focus. Redirects are left alone.
 */
export function useRoutePresentation(): void {
  const location = useLocation()
  const navigationType = useNavigationType()
  const previousPathname = useRef<string | null>(null)
  const presentedPathname = useRef<string | null>(null)
  const visitedPathnames = useRef(new Set<string>())
  const { pathname } = location
  const state = location.state as NavigationFocusState

  // Read by motion.css. Going back shows the page at once; a page seen before arrives in one quick step.
  useLayoutEffect(() => {
    if (presentedPathname.current === pathname) return
    const isReturning = navigationType === 'POP' && presentedPathname.current !== null
    const isRevisit = visitedPathnames.current.has(pathname)
    presentedPathname.current = pathname
    visitedPathnames.current.add(pathname)
    document.documentElement.dataset.navigation = isReturning ? 'back' : isRevisit ? 'revisit' : 'forward'
  }, [navigationType, pathname])

  useEffect(() => {
    const isFirstRoute = previousPathname.current === null
    const pathnameChanged = previousPathname.current !== pathname
    previousPathname.current = pathname
    const route = getRouteTitle(pathname)
    const canFocus = !isFirstRoute && navigationType !== 'REPLACE'
    let needsHeadingFocus = canFocus && (pathnameChanged || Boolean(state?.focusHeading)) && (Boolean(state?.focusHeading) || !state?.focusMain)
    let needsMainFocus = canFocus && Boolean(state?.focusMain) && !state?.focusHeading && pathnameChanged

    function sync(): void {
      const heading = readHeading()
      const recordTitle = route.usesRecordTitle ? readRecordTitle(heading) : ''
      document.title = formatDocumentTitle(recordTitle || route.title)
      if (needsHeadingFocus && heading) {
        needsHeadingFocus = false
        if (!heading.hasAttribute('tabindex')) heading.tabIndex = -1
        heading.focus({ preventScroll: true })
      }
      if (needsMainFocus) {
        const main = document.getElementById('main-content')
        if (main) {
          needsMainFocus = false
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
