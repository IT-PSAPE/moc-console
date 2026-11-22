import { createContext, useContext } from 'react'

export type SearchContextValue = {
    state: { isMenuOpen: boolean; isShortcutsOpen: boolean }
    actions: {
        openMenu: () => void
        setMenuOpen: (open: boolean) => void
        setShortcutsOpen: (open: boolean) => void
    }
    meta: Record<string, never>
}

export const SearchContext = createContext<SearchContextValue | null>(null)

export function useSearch(): SearchContextValue {
    const context = useContext(SearchContext)
    if (!context) throw new Error('Search parts must be used within Search.Root')
    return context
}
