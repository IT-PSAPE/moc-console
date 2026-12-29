import { useEffect, useLayoutEffect, useRef } from 'react'
import { createPath, useLocation, useNavigationType } from 'react-router-dom'
import { usePageKey } from '@/hooks/use-page-key'
import { navigationHistory } from '@/lib/navigation-history'

const restoreWaitMs = 3000

/**
 * Keeps the reader's place. A new page starts at the top; going back returns to
 * the exact spot that was left, waiting briefly for the list to be tall enough.
 */
export function useScrollMemory(regionId: string): void {
    const location = useLocation()
    const navigationType = useNavigationType()
    const previousPageKey = useRef<string | null>(null)
    const path = createPath(location)
    const pageKey = usePageKey()

    useEffect(() => {
        const region = document.getElementById(regionId)
        if (!region) return
        const page = region
        function handleScroll(event: Event) {
            const scroller = findScroller(page)
            if (event.target === scroller) navigationHistory.rememberScroll(scroller.scrollTop)
        }
        // Captured, because the scroll events of a list inside the region do not bubble up to it.
        page.addEventListener('scroll', handleScroll, { passive: true, capture: true })
        return () => page.removeEventListener('scroll', handleScroll, { capture: true })
    }, [regionId])

    useLayoutEffect(() => {
        const index = readHistoryIndex()
        const isNewPage = previousPageKey.current !== pageKey
        const isFirstPage = previousPageKey.current === null
        previousPageKey.current = pageKey
        const target = navigationType === 'POP' ? navigationHistory.readScroll(index) : 0
        navigationHistory.enter(index, path, navigationType === 'PUSH', !isNewPage)
        const region = document.getElementById(regionId)
        if (!region || !isNewPage || isFirstPage) return
        return restoreScroll(region, target)
    }, [location.key, navigationType, pageKey, path, regionId])
}

function readHistoryIndex(): number {
    const state: unknown = window.history.state
    return state && typeof state === 'object' && 'idx' in state && typeof state.idx === 'number' ? state.idx : 0
}

/** A page scrolls as a whole unless one of its parts, such as the list of a split panel, scrolls for it. */
function findScroller(region: HTMLElement): HTMLElement {
    const scrollers = [...region.querySelectorAll<HTMLElement>('[data-page-scroller]')]
    return scrollers.findLast((scroller) => getComputedStyle(scroller).overflowY !== 'visible') ?? region
}

function scrollRegionTo(region: HTMLElement, target: number): boolean {
    const scroller = findScroller(region)
    scroller.scrollTop = target
    return Math.abs(scroller.scrollTop - target) < 1
}

function restoreScroll(region: HTMLElement, target: number): (() => void) | undefined {
    if (scrollRegionTo(region, target)) return

    // The list is still loading. Follow it as it grows, and stop as soon as the reader moves.
    const controller = new AbortController()
    const observer = new MutationObserver(follow)
    const timeout = window.setTimeout(stop, restoreWaitMs)

    function stop() {
        observer.disconnect()
        window.clearTimeout(timeout)
        controller.abort()
    }

    function follow() {
        if (scrollRegionTo(region, target)) stop()
    }

    observer.observe(region, { childList: true, subtree: true })
    for (const type of ['touchstart', 'wheel', 'keydown']) region.addEventListener(type, stop, { passive: true, signal: controller.signal })
    return stop
}
