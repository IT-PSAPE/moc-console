import { useScheduledMessagesContext } from '../scheduled-messages-context'
import { ScheduledMessageBody } from './scheduled-message-body'

// Loaded on demand so the Messages list never downloads the rich-text editor.
export function ScheduledOccurrenceBodyField() {
    const { state, actions, meta } = useScheduledMessagesContext()
    if (!meta.editPreview) return null
    return <ScheduledMessageBody.Root body={state.edit.value} onChange={actions.changeEditBody} primaryPreview={meta.editPreview} followUpPreview={null} timezone={meta.workspaceTimezone}>
        <ScheduledMessageBody.Editor />
    </ScheduledMessageBody.Root>
}
