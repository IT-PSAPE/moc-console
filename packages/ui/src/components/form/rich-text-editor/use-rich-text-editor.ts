import { useEffect, useMemo, useRef, useState, type MouseEvent } from 'react'
import { useEditor, useEditorState, type Editor } from '@tiptap/react'
import { DOMParser as SchemaDOMParser, Mark, Node as ProseMirrorNode } from '@tiptap/pm/model'
import { formatSelectedVariable, selectedVariable } from './rich-text-variable'
import { richTextExtensions } from './rich-text-extensions'

export type RichTextCommand = 'bold' | 'italic' | 'underline' | 'strike' | 'code' | 'highlight' | 'subscript' | 'superscript' | 'paragraph' | 'h1' | 'h2' | 'h3' | 'h4' | 'h5' | 'h6' | 'blockquote' | 'bulletList' | 'orderedList' | 'codeBlock' | 'divider' | 'table' | 'addRow' | 'addColumn' | 'deleteRow' | 'deleteColumn' | 'deleteTable' | 'undo' | 'redo' | 'clear' | 'unlink'

function sameEditorContent(left: ProseMirrorNode, right: ProseMirrorNode): boolean {
    if (left.type !== right.type) return false
    if (left.type.name === 'dateTime') {
        const leftAttrs = Object.fromEntries(Object.entries(left.attrs).filter(([name]) => name !== 'pickerOpen'))
        const rightAttrs = Object.fromEntries(Object.entries(right.attrs).filter(([name]) => name !== 'pickerOpen'))
        if (JSON.stringify(leftAttrs) !== JSON.stringify(rightAttrs) || !Mark.sameSet(left.marks, right.marks)) return false
    } else if (!left.sameMarkup(right)) {
        return false
    }
    if (left.isText || right.isText) return left.text === right.text
    if (left.childCount !== right.childCount) return false
    for (let index = 0; index < left.childCount; index++) {
        if (!sameEditorContent(left.child(index), right.child(index))) return false
    }
    return true
}

function runCommand(editor: Editor, command: RichTextCommand): void {
    if (formatSelectedVariable(editor, command)) { editor.commands.focus(); return }
    const chain = editor.chain().focus()
    if (/^h[1-6]$/.test(command)) {
        chain.toggleHeading({ level: Number(command[1]) as 1 | 2 | 3 | 4 | 5 | 6 }).run()
        return
    }
    switch (command) {
        case 'bold': chain.toggleBold().run(); break
        case 'italic': chain.toggleItalic().run(); break
        case 'underline': chain.toggleUnderline().run(); break
        case 'strike': chain.toggleStrike().run(); break
        case 'code': chain.toggleCode().run(); break
        case 'highlight': chain.toggleHighlight().run(); break
        case 'subscript': chain.toggleSubscript().run(); break
        case 'superscript': chain.toggleSuperscript().run(); break
        case 'paragraph': chain.setParagraph().run(); break
        case 'blockquote': chain.toggleBlockquote().run(); break
        case 'bulletList': chain.toggleBulletList().run(); break
        case 'orderedList': chain.toggleOrderedList().run(); break
        case 'codeBlock': chain.toggleCodeBlock().run(); break
        case 'divider': chain.setHorizontalRule().run(); break
        case 'table': chain.insertTable({ rows: 3, cols: 2, withHeaderRow: true }).run(); break
        case 'addRow': chain.addRowAfter().run(); break
        case 'addColumn': chain.addColumnAfter().run(); break
        case 'deleteRow': chain.deleteRow().run(); break
        case 'deleteColumn': chain.deleteColumn().run(); break
        case 'deleteTable': chain.deleteTable().run(); break
        case 'undo': chain.undo().run(); break
        case 'redo': chain.redo().run(); break
        case 'clear': chain.unsetAllMarks().clearNodes().run(); break
        case 'unlink': chain.unsetLink().run(); break
    }
}

function readSelectionState({ editor }: { editor: Editor | null }): { activeCommands: RichTextCommand[]; disabledCommands: RichTextCommand[]; inTable: boolean } {
    const commands: RichTextCommand[] = ['bold', 'italic', 'underline', 'strike', 'code', 'highlight', 'subscript', 'superscript']
    const variable = editor ? selectedVariable(editor) : null
    return {
        activeCommands: commands.filter(command => editor?.isActive(command) || variable?.node.marks.some(mark => mark.type.name === command)),
        disabledCommands: editor?.isActive('code') ? commands.filter(command => command !== 'code') : variable ? ['code'] : [],
        inTable: editor?.isActive('table') ?? false,
    }
}

export function useRichTextEditor({ value, onChange, disabled = false, dateTimeTimeZone }: { value: string; onChange: (html: string) => void; disabled?: boolean; dateTimeTimeZone?: string }) {
    const lastEmitted = useRef(value)
    const [contentLabel, setContentLabel] = useState<string | undefined>(undefined)
    const [linkUrl, setLinkUrl] = useState('')
    const [linkOpen, setLinkOpen] = useState(false)
    const extensions = useMemo(() => richTextExtensions(dateTimeTimeZone), [dateTimeTimeZone])
    const editor = useEditor({
        extensions,
        content: value,
        parseOptions: { preserveWhitespace: true },
        editable: !disabled,
        editorProps: { attributes: { role: 'textbox', 'aria-multiline': 'true', 'aria-label': contentLabel?.trim() || 'Rich text editor', class: 'min-h-72 p-4 outline-none' } },
        onUpdate({ editor: current }) {
            lastEmitted.current = current.getHTML()
            onChange(lastEmitted.current)
        },
    })
    const selection = useEditorState({ editor, selector: readSelectionState })

    useEffect(() => {
        if (editor && value !== lastEmitted.current) {
            const document = new DOMParser().parseFromString(value, 'text/html')
            const nextDocument = SchemaDOMParser.fromSchema(editor.schema).parse(document.body, { preserveWhitespace: true })
            if (!sameEditorContent(editor.state.doc, nextDocument)) editor.commands.setContent(value, { emitUpdate: false, parseOptions: { preserveWhitespace: true } })
            lastEmitted.current = value
        }
    }, [editor, value])
    useEffect(() => { editor?.setEditable(!disabled, false) }, [disabled, editor])

    function command(value: RichTextCommand): void { if (editor && !disabled) runCommand(editor, value) }
    function insertVariable(name: string): void {
        if (disabled) return
        if (editor?.isActive('codeBlock')) {
            editor.chain().focus().insertContent({ type: 'text', text: `{{${name}}}` }).run()
            return
        }
        if (!editor) return
        const variable = selectedVariable(editor)
        const marks = (variable?.node.marks ?? editor.state.storedMarks ?? editor.state.selection.$from.marks()).filter(mark => mark.type.name !== 'code').map(mark => mark.toJSON())
        if (variable) editor.commands.setTextSelection({ from: variable.position, to: variable.position + variable.node.nodeSize })
        editor.chain().focus().insertContent([
            ...(editor.isActive('code') && editor.state.selection.empty ? [{ type: 'text', text: ' ', marks: [] }] : []),
            { type: 'variable', marks, content: [{ type: 'text', text: name }] },
            { type: 'text', text: ' ', marks: [] },
        ]).unsetCode().run()
    }
    function preserveSelection(event: MouseEvent): void { event.preventDefault() }
    function openLink(): void {
        setLinkUrl(String(editor?.getAttributes('link').href ?? ''))
        setLinkOpen(true)
    }
    function closeLink(): void { setLinkOpen(false) }
    function applyLink(): void {
        if (!editor || disabled || !linkUrl.trim()) return
        if (editor.chain().focus().extendMarkRange('link').setLink({ href: linkUrl.trim() }).run()) closeLink()
    }
    return {
        state: { editor, selection, disabled, linkOpen, linkUrl, linkValid: Boolean(linkUrl.trim() && editor?.can().setLink({ href: linkUrl.trim() })) },
        actions: { setContentLabel, command, insertVariable, preserveSelection, openLink, closeLink, applyLink, setLinkUrl },
        meta: { lastEmitted, dateTimeTimeZone },
    }
}
