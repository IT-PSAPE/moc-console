import type { RichTextCommand } from './use-rich-text-editor'

export type RichTextCommandItem = { command: RichTextCommand; label: string }

export const headingCommands: readonly RichTextCommandItem[] = [
    { command: 'paragraph', label: 'Paragraph' },
    { command: 'h1', label: 'Heading 1' },
    { command: 'h2', label: 'Heading 2' },
    { command: 'h3', label: 'Heading 3' },
    { command: 'h4', label: 'Heading 4' },
    { command: 'h5', label: 'Heading 5' },
    { command: 'h6', label: 'Heading 6' },
]
export const blockCommands: readonly RichTextCommandItem[] = [
    { command: 'bulletList', label: 'Bullet list' },
    { command: 'orderedList', label: 'Numbered list' },
    { command: 'blockquote', label: 'Quote' },
    { command: 'codeBlock', label: 'Code block' },
]
export const insertCommands: readonly RichTextCommandItem[] = [
    { command: 'table', label: 'Table' },
    { command: 'divider', label: 'Divider' },
]
export const extendedFormattingCommands: readonly RichTextCommandItem[] = [
    { command: 'highlight', label: 'Highlight' },
    { command: 'subscript', label: 'Subscript' },
    { command: 'superscript', label: 'Superscript' },
    { command: 'unlink', label: 'Remove link' },
    { command: 'clear', label: 'Clear formatting' },
]
export const tableCommands: readonly RichTextCommandItem[] = [
    { command: 'addRow', label: 'Add row below' },
    { command: 'addColumn', label: 'Add column after' },
    { command: 'deleteRow', label: 'Delete row' },
    { command: 'deleteColumn', label: 'Delete column' },
    { command: 'deleteTable', label: 'Delete table' },
]
