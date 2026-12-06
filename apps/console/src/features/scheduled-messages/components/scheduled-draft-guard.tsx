import { UnsavedChangesDialog } from '@moc/ui/components/overlays/unsaved-changes-dialog'
import { useScheduledMessagesContext } from '../scheduled-messages-context'

export function ScheduledDraftGuard() {
    const { state, actions } = useScheduledMessagesContext()
    return <UnsavedChangesDialog open={state.draftGuardOpen} onSave={actions.keepDraftAndLeave} onDiscard={actions.discardDraftAndLeave} onCancel={actions.stayOnDraft} message="This message isn't scheduled yet. Saving keeps it as a draft for this session." />
}
