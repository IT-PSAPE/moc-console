type HistoryEntry = { path: string; scrollTop: number }

export type NavigationHistory = {
    /**
     * Records the page now on screen. A push also drops the pages that were ahead of it.
     * The same page at another address (a pane opened, a filter changed) has not moved.
     */
    enter: (index: number, path: string, isPush: boolean, isSamePage?: boolean) => void
    rememberScroll: (scrollTop: number) => void
    readScroll: (index: number) => number
    /** Steps from the current page back to the nearest one showing `path`, or null when it is not behind us. */
    stepsBackTo: (path: string) => number | null
}

export function createNavigationHistory(): NavigationHistory {
    const entries = new Map<number, HistoryEntry>()
    let currentIndex = 0

    return {
        enter(index, path, isPush, isSamePage = false) {
            const unmoved = isSamePage ? entries.get(currentIndex)?.scrollTop : undefined
            currentIndex = index
            if (isPush) {
                for (const known of entries.keys()) if (known >= index) entries.delete(known)
            }
            entries.set(index, { path, scrollTop: unmoved ?? entries.get(index)?.scrollTop ?? 0 })
        },
        rememberScroll(scrollTop) {
            const entry = entries.get(currentIndex)
            if (entry) entry.scrollTop = scrollTop
        },
        readScroll(index) {
            return entries.get(index)?.scrollTop ?? 0
        },
        stepsBackTo(path) {
            for (let index = currentIndex - 1; index >= 0; index--) {
                if (entries.get(index)?.path === path) return index - currentIndex
            }
            return null
        },
    }
}

/** This tab's history since the app loaded. After a reload it is empty, and links behave as plain links. */
export const navigationHistory = createNavigationHistory()
