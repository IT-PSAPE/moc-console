import { RichTextEditor } from '@moc/ui/components/form/rich-text-editor'
import { useScheduledMessageBodyContext } from './scheduled-message-body-context'

export function ScheduledMessageBodyEditorView() {
    const { state } = useScheduledMessageBodyContext()
    if (state.view !== 'editor') return null
    return <>
        <RichTextEditor.Content aria-label="Message body" className="relative rounded-none border-0 shadow-none [&_.tiptap]:min-h-[clamp(8rem,30dvh,16rem)] [&_.tiptap]:px-3 [&_.tiptap]:py-2 [&_.tiptap]:[overflow-wrap:anywhere]" />
        <RichTextEditor.BlockPicker />
    </>
}
