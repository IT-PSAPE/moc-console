import { FloatingMenu, type FloatingMenuProps } from '@tiptap/react/menus'
import { Plus } from '../../../icons'
import { Button } from '../../controls/button'
import { Popover } from '../../overlays/popover'
import { blockCommands, headingCommands, insertCommands, type RichTextCommandItem } from './rich-text-command-groups'
import { useRichTextEditorContext } from './rich-text-editor-context'
import { richTextBlockPickerKey, useRichTextBlockPicker } from './use-rich-text-block-picker'

const blockTypes = [...headingCommands.slice(0, 4), ...blockCommands, ...insertCommands, ...headingCommands.slice(4)]

const isEmptyParagraph: NonNullable<FloatingMenuProps['shouldShow']> = ({ editor, view, state }) => {
    const { $head, empty } = state.selection
    return editor.isEditable && view.hasFocus() && empty && $head.depth === 1
        && $head.parent.type.name === 'paragraph' && $head.parent.childCount === 0
}

export function RichTextEditorBlockPicker() {
    const { state: { editor, disabled }, actions } = useRichTextEditorContext()
    const { wrapper, trigger, position, leaveTrigger, changeOpen, restoreFocus } = useRichTextBlockPicker(editor)
    if (!editor || disabled) return null

    function renderBlockType({ command, label }: RichTextCommandItem) {
        function chooseBlockType(): void { actions.command(command) }
        return <Popover.Close key={command}>
            <Button type="button" size="sm" variant="ghost" onClick={chooseBlockType} className="justify-start">{label}</Button>
        </Popover.Close>
    }

    return <FloatingMenu ref={wrapper} editor={editor} pluginKey={richTextBlockPickerKey} shouldShow={isEmptyParagraph} updateDelay={0} options={position}>
        <Popover placement="bottom-start" onOpenChange={changeOpen}>
            <Popover.Trigger onBlur={leaveTrigger}>
                <Button.Unstyled ref={trigger} type="button" aria-label="Add block" className="inline-flex size-8 cursor-pointer items-center justify-center rounded bg-transparent text-secondary hover:text-primary focus-visible:outline-2 focus-visible:outline-border-brand">
                    <Plus aria-hidden="true" weight="regular" className="size-3.5" />
                </Button.Unstyled>
            </Popover.Trigger>
            <Popover.Panel aria-label="Block type" finalFocus={restoreFocus} className="max-h-[min(18rem,55dvh,var(--available-height,55dvh))] p-1">
                {blockTypes.map(renderBlockType)}
            </Popover.Panel>
        </Popover>
    </FloatingMenu>
}
