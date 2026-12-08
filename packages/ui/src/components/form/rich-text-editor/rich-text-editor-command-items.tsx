import type { RichTextCommandItem } from './rich-text-command-groups'
import { RichTextEditorMenuCommand } from './rich-text-editor-menu-command'

export function RichTextEditorCommandItems({ items }: { items: readonly RichTextCommandItem[] }) {
    function renderItem({ command, label }: RichTextCommandItem) {
        return <RichTextEditorMenuCommand key={command} command={command}>{label}</RichTextEditorMenuCommand>
    }
    return <>{items.map(renderItem)}</>
}
