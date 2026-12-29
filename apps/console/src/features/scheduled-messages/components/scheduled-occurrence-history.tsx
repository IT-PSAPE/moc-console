import { ItemDiscussionPanel } from '@/features/item-discussion/item-discussion-panel'
import { Paragraph } from '@moc/ui/components/display/text'
import { Modal } from '@moc/ui/components/overlays/modal'
import { useScheduledMessagesContext } from '../scheduled-messages-context'

export function ScheduledOccurrenceHistory() {
    const { state, actions } = useScheduledMessagesContext()
    const occurrence = state.details

    return (
        <Modal open={occurrence !== null} onOpenChange={actions.changeDetailsOpen}>
            <Modal.Portal>
                <Modal.Backdrop />
                <Modal.Positioner>
                    <Modal.Panel className="max-w-lg">
                        <Modal.Header>{occurrence?.label ?? 'Message activity'}</Modal.Header>
                        <Modal.Content>
                            {occurrence && (
                                <>
                                    <Paragraph.sm className="text-tertiary">{occurrence.summary}</Paragraph.sm>
                                    <ItemDiscussionPanel kind="scheduled-message" itemId={occurrence.id} enabled={occurrence !== null} />
                                </>
                            )}
                        </Modal.Content>
                    </Modal.Panel>
                </Modal.Positioner>
            </Modal.Portal>
        </Modal>
    )
}
