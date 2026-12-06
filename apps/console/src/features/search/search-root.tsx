import { useCallback, useMemo, useState, type ReactNode } from 'react'
import { SearchContext, type SearchContextValue } from './search-context'
import { useSearchShortcuts } from './use-search-shortcuts'

type SearchRootProps = {
    children: ReactNode
}

/** Owns whether the search menu and the shortcuts dialog are open, and listens for their keyboard shortcuts. */
export function SearchRoot({ children }: SearchRootProps) {
    const [isMenuOpen, setMenuOpen] = useState(false)
    const [isShortcutsOpen, setShortcutsOpen] = useState(false)
    const openMenu = useCallback(() => setMenuOpen(true), [])
    const openShortcuts = useCallback(() => setShortcutsOpen(true), [])

    useSearchShortcuts({ isMenuOpen, setMenuOpen, openShortcuts })

    const value = useMemo<SearchContextValue>(() => ({
        state: { isMenuOpen, isShortcutsOpen },
        actions: { openMenu, setMenuOpen, setShortcutsOpen },
        meta: {},
    }), [isMenuOpen, isShortcutsOpen, openMenu])

    return <SearchContext.Provider value={value}>{children}</SearchContext.Provider>
}
