import * as React from 'react'
import type { EditorOptions } from '@tiptap/core'
import { expect, test, vi } from 'vitest'
import { createMockReactModule, HookRuntime } from '../../../../../apps/broadcast/src/features/test-hook-runtime'

let options: Partial<EditorOptions> = {}
vi.doMock('react', () => ({ ...React, ...createMockReactModule() }))
vi.doMock('@tiptap/react', () => ({ useEditor: (next: Partial<EditorOptions>) => { options = next; return null }, useEditorState: () => null }))
vi.doMock('../../../../../../packages/ui/src/components/form/rich-text-editor/rich-text-extensions', () => ({ richTextExtensions: () => [] }))
const { useRichTextEditor } = await import('../../../../../../packages/ui/src/components/form/rich-text-editor/use-rich-text-editor')
const { useRichTextEditorContentLabel } = await import('../../../../../../packages/ui/src/components/form/rich-text-editor/use-rich-text-editor-content-label')

function ignoreChange(): void {}
function useLabeledEditor({ label, body }: { label?: string; body: string }): void {
    const editor = useRichTextEditor({ value: body, onChange: ignoreChange })
    useRichTextEditorContentLabel(label, editor.actions.setContentLabel)
}
function attributes(): unknown { return options.editorProps?.attributes }

test('names the actual multiline editor, retains its name across content renders, and updates renamed content slots', () => {
    const runtime = new HookRuntime(useLabeledEditor)
    runtime.render({ label: 'Message body', body: '<p>Original</p>' })
    runtime.rerender()
    expect(attributes()).toMatchObject({ role: 'textbox', 'aria-multiline': 'true', 'aria-label': 'Message body' })
    runtime.render({ label: 'Message body', body: '<p>Updated</p>' })
    expect(attributes()).toMatchObject({ 'aria-label': 'Message body' })
    runtime.render({ label: 'Message template body', body: '<p>Updated</p>' })
    runtime.rerender()
    expect(attributes()).toMatchObject({ role: 'textbox', 'aria-multiline': 'true', 'aria-label': 'Message template body' })
    runtime.render({ body: '<p>Fallback</p>' })
    runtime.rerender()
    expect(attributes()).toMatchObject({ 'aria-label': 'Rich text editor' })
    runtime.unmount()
})
