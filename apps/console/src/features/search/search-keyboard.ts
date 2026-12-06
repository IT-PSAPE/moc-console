const editableSelector = 'input, textarea, select, [contenteditable="true"], [role="textbox"], [role="combobox"]'

/** True while focus is in a field or editor, where typing must never trigger a shortcut. */
export function isEditableTarget(target: EventTarget | null): boolean {
    if (!(target instanceof HTMLElement)) return false
    return target.isContentEditable || target.closest(editableSelector) !== null
}

/** True while any dialog, sheet or drawer is showing in the overlay layer. */
export function isOverlayOpen(): boolean {
    return document.getElementById('overlay-root')?.querySelector('[role="dialog"], [role="alertdialog"]') != null
}

function isVisible(element: HTMLElement): boolean {
    return element.getClientRects().length > 0
}

/** Focuses the first visible search field in the page content. Returns false when the page has none. */
export function focusPageSearch(): boolean {
    const fields = document.querySelectorAll<HTMLInputElement>('#main-content input[aria-label^="Search"]')
    const field = Array.from(fields).find(isVisible)
    if (!field) return false
    field.focus()
    field.select()
    return true
}

export type SearchShortcut = 'toggle-menu' | 'focus-page-search' | 'show-shortcuts'

type ShortcutKey = Pick<KeyboardEvent, 'altKey' | 'ctrlKey' | 'key' | 'metaKey'>
type ShortcutContext = { isEditable: boolean; isMenuOpen: boolean; isOverlayOpen: boolean }

/**
 * Decides what a key press means. Cmd/Ctrl+K works from anywhere except behind
 * another dialog; "/" and "?" never fire while typing, while the menu is open
 * or while any dialog is open.
 */
export function resolveSearchShortcut(event: ShortcutKey, { isEditable, isMenuOpen, isOverlayOpen: isDialogOpen }: ShortcutContext): SearchShortcut | null {
    const hasCommandModifier = event.metaKey || event.ctrlKey
    if (hasCommandModifier && !event.altKey && event.key.toLowerCase() === 'k') return isMenuOpen || !isDialogOpen ? 'toggle-menu' : null
    if (hasCommandModifier || event.altKey || isMenuOpen || isDialogOpen || isEditable) return null
    if (event.key === '/') return 'focus-page-search'
    if (event.key === '?') return 'show-shortcuts'
    return null
}
