import { useEffect } from 'react'

/** Keep the editable node's name in the root's persistent Tiptap editorProps. */
export function useRichTextEditorContentLabel(label: string | undefined, setLabel: (label: string | undefined) => void): void {
    useEffect(() => {
        setLabel(label)
        return () => { setLabel(undefined) }
    }, [label, setLabel])
}
