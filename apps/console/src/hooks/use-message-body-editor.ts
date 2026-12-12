import { useMemo, useState } from 'react'
import { editorHtmlToMessageBody, messageBodyToEditorHtml } from '@/lib/message-editor-html'

export type MessageBodyEditor = {
    state: { editorHtml: string }
    actions: { changeRichBody: (html: string) => void }
}

export function useMessageBodyEditor(body: string, onChange: (body: string) => void): MessageBodyEditor {
    const [draft, setDraft] = useState<{ body: string; html: string } | null>(null)
    const editorHtml = useMemo(() => draft?.body === body ? draft.html : messageBodyToEditorHtml(body), [body, draft])

    function changeRichBody(html: string): void {
        const nextBody = editorHtmlToMessageBody(html)
        // The persisted format trims trailing line breaks. Keep the live HTML while typing.
        setDraft({ body: nextBody, html })
        onChange(nextBody)
    }

    return { state: { editorHtml }, actions: { changeRichBody } }
}
