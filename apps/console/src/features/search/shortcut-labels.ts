/** The modifier key for this platform, as shown in shortcut hints. */
export const modifierKeyLabel = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent) ? '⌘' : 'Ctrl'

export type ShortcutGroup = { title: string; shortcuts: { label: string; keys: string[] }[] }

export const shortcutGroups: ShortcutGroup[] = [
    {
        title: 'General',
        shortcuts: [
            { label: 'Open search', keys: [modifierKeyLabel, 'K'] },
            { label: 'Focus the page search', keys: ['/'] },
            { label: 'Show keyboard shortcuts', keys: ['?'] },
        ],
    },
    {
        title: 'In search',
        shortcuts: [
            { label: 'Move between results', keys: ['↑', '↓'] },
            { label: 'Open the result', keys: ['Enter'] },
            { label: 'Close', keys: ['Esc'] },
        ],
    },
]
