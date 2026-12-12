import { RichTextEditor } from '@moc/ui/components/form/rich-text-editor'
import { Card } from '@moc/ui/components/display/card'
import { ScheduledMessageBodyViewSwitch } from './scheduled-message-body-view-switch'
import { useScheduledMessageBodyContext } from './scheduled-message-body-context'
import { ScheduledMessageBodyEditorView } from './scheduled-message-body-editor-view'
import { ScheduledMessageBodyPreviewView } from './scheduled-message-body-preview-view'

export function ScheduledMessageBodyEditor() {
    const { state, actions, meta } = useScheduledMessageBodyContext()
    return <RichTextEditor.Root value={state.editorHtml} onChange={actions.changeRichBody} dateTimeTimeZone={meta.timezone}>
        <Card className="shrink-0 border-primary">
            <Card.Header tight className="min-h-0 px-2 py-1"><ScheduledMessageBodyViewSwitch /></Card.Header>
            <RichTextEditor.DateTime />
            <ScheduledMessageBodyEditorView />
            <ScheduledMessageBodyPreviewView />
        </Card>
    </RichTextEditor.Root>
}
