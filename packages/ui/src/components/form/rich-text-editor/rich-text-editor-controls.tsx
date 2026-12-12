import { TextB as Bold, TextItalic as Italic, TextUnderline as Underline, TextStrikethrough as Strikethrough, Code, Link, ArrowCounterClockwise as UndoAction, ArrowUUpRight as RedoAction, CaretDown as NavArrowDown, Plus, Columns as Table2Columns } from '../../../icons'
import { Button } from '../../controls/button'
import { Dropdown } from '../../overlays/dropdown'
import { RichTextEditorCommand } from './rich-text-editor-command'
import { RichTextEditorCommandItems } from './rich-text-editor-command-items'
import { blockCommands, extendedFormattingCommands, headingCommands, insertCommands, tableCommands } from './rich-text-command-groups'
import { RichTextEditorLinkDialog } from './rich-text-editor-link-dialog'
import { useRichTextEditorContext } from './rich-text-editor-context'
export function RichTextEditorControls() {
    const { state, actions } = useRichTextEditorContext()
    return <>
            <Dropdown><Dropdown.Trigger><Button variant="ghost" size="sm" icon={<NavArrowDown />} className="rounded-md">Text style</Button></Dropdown.Trigger><Dropdown.Panel>
                <RichTextEditorCommandItems items={headingCommands} />
            </Dropdown.Panel></Dropdown>
            <RichTextEditorCommand command="bold" label="Bold" icon={<Bold />} />
            <RichTextEditorCommand command="italic" label="Italic" icon={<Italic />} />
            <RichTextEditorCommand command="underline" label="Underline" icon={<Underline />} />
            <RichTextEditorCommand command="strike" label="Strikethrough" icon={<Strikethrough />} />
            <RichTextEditorCommand command="code" label="Inline code" icon={<Code />} />
            <Button.Icon variant="ghost" size="sm" icon={<Link />} aria-label="Edit link" title="Edit link" onMouseDown={actions.preserveSelection} onClick={actions.openLink} disabled={state.disabled || state.selection?.activeCommands.includes('code')} className="rounded-md" />
            <Dropdown><Dropdown.Trigger><Button variant="ghost" size="sm" icon={<Plus />} className="rounded-md">Insert</Button></Dropdown.Trigger><Dropdown.Panel>
                <RichTextEditorCommandItems items={insertCommands} />
                <RichTextEditorCommandItems items={blockCommands} />
                <Dropdown.Separator />
                <RichTextEditorCommandItems items={extendedFormattingCommands} />
            </Dropdown.Panel></Dropdown>
            {state.selection?.inTable && <Dropdown><Dropdown.Trigger><Button variant="ghost" size="sm" icon={<Table2Columns />} className="rounded-md">Table</Button></Dropdown.Trigger><Dropdown.Panel>
                <RichTextEditorCommandItems items={tableCommands} />
            </Dropdown.Panel></Dropdown>}
            <RichTextEditorCommand command="undo" label="Undo" icon={<UndoAction />} />
            <RichTextEditorCommand command="redo" label="Redo" icon={<RedoAction />} />
        <RichTextEditorLinkDialog />
    </>
}
