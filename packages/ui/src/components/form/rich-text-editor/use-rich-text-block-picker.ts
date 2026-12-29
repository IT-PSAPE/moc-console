import type { Editor } from '@tiptap/core'
import type { FloatingMenuProps } from '@tiptap/react/menus'
import { useEffect, useMemo, useRef, type FocusEvent } from 'react'
import type { PopoverChangeEventDetails } from '../../overlays/popover'

export const richTextBlockPickerKey = 'richTextBlockPicker'

export function useRichTextBlockPicker(editor: Editor | null) {
    const wrapper = useRef<HTMLDivElement>(null)
    const trigger = useRef<HTMLButtonElement>(null)
    const open = useRef(false)
    const returnToEditor = useRef(false)
    const position = useMemo<FloatingMenuProps['options']>(() => ({
        placement: 'right', offset: 4, flip: false, shift: false,
        onShow() {
            // Only the actual button needs to be a stop in the tab order.
            if (wrapper.current) wrapper.current.tabIndex = -1
        },
    }), [])

    useEffect(() => {
        if (!editor || editor.isDestroyed) return
        const currentEditor = editor
        const content = editor.view.dom
        const page = content.ownerDocument

        function focusAddBlock(event: KeyboardEvent): void {
            if (event.target !== content || event.key !== 'Tab' || event.defaultPrevented || event.isComposing) return
            if (event.shiftKey || event.altKey || event.ctrlKey || event.metaKey) return
            const button = trigger.current
            // Tiptap attaches the floating button only while its empty block is active.
            if (!button?.isConnected) return
            event.preventDefault()
            button.focus()
        }

        // Placed while the page around it was still moving in, the button would stay where the line was then.
        function followSettledPage(event: Event): void {
            const isAround = event.target instanceof Node && event.target.contains(content)
            if (!isAround || !trigger.current?.isConnected || currentEditor.isDestroyed) return
            currentEditor.view.dispatch(currentEditor.state.tr.setMeta(richTextBlockPickerKey, 'updatePosition'))
        }

        content.addEventListener('keydown', focusAddBlock)
        page.addEventListener('animationend', followSettledPage)
        page.addEventListener('transitionend', followSettledPage)
        return () => {
            content.removeEventListener('keydown', focusAddBlock)
            page.removeEventListener('animationend', followSettledPage)
            page.removeEventListener('transitionend', followSettledPage)
        }
    }, [editor])

    function hide(): void {
        if (editor && !editor.isDestroyed) editor.view.dispatch(editor.state.tr.setMeta(richTextBlockPickerKey, 'hide'))
    }

    function leaveTrigger(event: FocusEvent<HTMLElement>): void {
        if (!open.current && event.relatedTarget !== editor?.view.dom) hide()
    }

    function changeOpen(nextOpen: boolean, { reason }: PopoverChangeEventDetails): void {
        open.current = nextOpen
        returnToEditor.current = !nextOpen && (reason === 'escape-key' || reason === 'close-press' || reason === 'trigger-press')
        if (!nextOpen && !returnToEditor.current) hide()
    }

    function restoreFocus(): HTMLElement | false {
        return returnToEditor.current && editor && !editor.isDestroyed ? editor.view.dom : false
    }

    return { wrapper, trigger, position, leaveTrigger, changeOpen, restoreFocus }
}
