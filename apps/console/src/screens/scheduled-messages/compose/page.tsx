import { Suspense } from 'react'
import { Link } from 'react-router-dom'
import { Label } from '@moc/ui/components/display/text'
import { Button } from '@moc/ui/components/controls/button'
import { SplitPanel } from '@moc/ui/components/layout/split-panel'
import { LoadingSpinner } from '@moc/ui/components/feedback/spinner'
import { ScheduledMessages } from '@/features/scheduled-messages/scheduled-messages'
import { useScheduledMessagesContext } from '@/features/scheduled-messages/scheduled-messages-context'
import { routes } from '../../console-routes'

export function ScheduledMessageComposeScreen() {
    const { state, actions, meta } = useScheduledMessagesContext()
    const sendNow = state.draft.sendMode === 'now'
    return <>
        <SplitPanel.Header>
            <SplitPanel.Close aria-label="Close message composer" />
            <Label.md className="min-w-0 flex-1">New message</Label.md>
        </SplitPanel.Header>
        <SplitPanel.Content className="@container">
            <Suspense fallback={<LoadingSpinner size="lg" />}><ScheduledMessages.Composer /></Suspense>
        </SplitPanel.Content>
        <SplitPanel.Footer>
            <Button.Link variant="secondary" render={<Link to={`/${routes.scheduledMessages}`} />}>Cancel</Button.Link>
            <Button disabled={state.isInitialLoading || state.busy || !meta.canReviewDestination || Boolean(meta.creationPreviewError)} onClick={actions.requestCreate}>{sendNow ? 'Review send' : 'Review schedule'}</Button>
        </SplitPanel.Footer>
    </>
}
