import { Modal } from '@moc/ui/components/overlays/modal'
import { Button } from '@moc/ui/components/controls/button'
import { Paragraph } from '@moc/ui/components/display/text'
import { LoadingSpinner } from '@moc/ui/components/feedback/spinner'
import { ResourceLoadError } from '@/components/feedback/resource-load-error'
import { type NotificationEventDefinition } from '@moc/notifications'
import { useConnectEvents } from './use-connect-events'
import { ConnectEventRow } from './connect-event-row'

export type ConnectEventsTarget =
    | { kind: 'group'; workspaceId: string; groupChatId: string; groupTitle: string; threadId: number | null; topicName: string | null }
    | { kind: 'user'; workspaceId: string; userId: string; userName: string }

type ConnectEventsModalProps = {
    target: ConnectEventsTarget | null
    onClose: () => void
}

export function ConnectEventsModal({ target, onClose }: ConnectEventsModalProps) {
    const { state, actions } = useConnectEvents(target, onClose)

    function renderEvent(event: NotificationEventDefinition) {
        return (
            <ConnectEventRow
                key={event.key}
                event={event}
                connected={state.routeByEvent.has(event.key)}
                disabled={state.pendingKey === event.key}
                onToggle={actions.toggle}
            />
        )
    }

    function renderContent() {
        if (state.isLoading) return <div className="flex justify-center py-6"><LoadingSpinner size="lg" /></div>
        if (state.error) {
            return <ResourceLoadError title="Couldn't load event connections" error={state.error} onRetry={actions.retryRoutes} isRetrying={state.isLoading} />
        }
        return <div className="divide-y divide-secondary">{state.notificationOptions.map(renderEvent)}</div>
    }

    return (
        <Modal open={state.isOpen} onOpenChange={actions.changeOpen}>
            <Modal.Portal>
                <Modal.Backdrop />
                <Modal.Positioner>
                    <Modal.Panel className="max-w-lg">
                        <Modal.Header description={<Paragraph.xs className="min-w-0 wrap-anywhere text-tertiary">{state.destinationLabel}</Paragraph.xs>}>
                            Connect events
                        </Modal.Header>
                        <Modal.Content>
                            {renderContent()}
                        </Modal.Content>
                        <Modal.Footer><Modal.Close><Button variant="secondary">Done</Button></Modal.Close></Modal.Footer>
                    </Modal.Panel>
                </Modal.Positioner>
            </Modal.Portal>
        </Modal>
    )
}
