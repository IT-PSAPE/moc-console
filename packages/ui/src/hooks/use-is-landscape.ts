import { useSyncExternalStore } from 'react'

export const LANDSCAPE_BREAKPOINT = 768

let landscapeQuery: MediaQueryList | null = null

function getLandscapeQuery(): MediaQueryList {
    landscapeQuery ??= window.matchMedia(`(width < ${LANDSCAPE_BREAKPOINT}px)`)
    return landscapeQuery
}

function subscribe(callback: () => void): () => void {
    const query = getLandscapeQuery()
    query.addEventListener('change', callback)
    return () => query.removeEventListener('change', callback)
}

// React calls this on every render. `window.innerWidth` would make the browser
// lay the page out right there: slow, and it froze a released sheet at a
// half-applied position, so the sheet jumped to the top before it settled.
function getSnapshot(): boolean {
    return getLandscapeQuery().matches
}

function getServerSnapshot(): boolean {
    return false
}

export function useIsLandscape(): boolean {
    return useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot)
}
