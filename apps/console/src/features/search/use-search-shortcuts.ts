import { useEffect } from 'react'
import { focusPageSearch, isEditableTarget, isOverlayOpen, resolveSearchShortcut } from './search-keyboard'

type SearchShortcutOptions = {
    isMenuOpen: boolean
    setMenuOpen: (open: boolean) => void
    openShortcuts: () => void
}

/**
 * Global shortcuts: Cmd/Ctrl+K toggles the search menu, "/" focuses the page's
 * search field and "?" lists the shortcuts. See `resolveSearchShortcut` for when each applies.
 */
export function useSearchShortcuts({ isMenuOpen, setMenuOpen, openShortcuts }: SearchShortcutOptions) {
    useEffect(() => {
        function handleKeyDown(event: KeyboardEvent) {
            if (event.defaultPrevented || event.isComposing) return
            const shortcut = resolveSearchShortcut(event, { isEditable: isEditableTarget(event.target), isMenuOpen, isOverlayOpen: isOverlayOpen() })
            if (shortcut === 'toggle-menu') {
                event.preventDefault()
                setMenuOpen(!isMenuOpen)
            } else if (shortcut === 'focus-page-search') {
                if (focusPageSearch()) event.preventDefault()
            } else if (shortcut === 'show-shortcuts') {
                event.preventDefault()
                openShortcuts()
            }
        }

        document.addEventListener('keydown', handleKeyDown)
        return () => document.removeEventListener('keydown', handleKeyDown)
    }, [isMenuOpen, setMenuOpen, openShortcuts])
}
