import { Link } from 'react-router-dom'
import { ClockCounterClockwise as ClockRotateRight, ArrowCounterClockwise as Restart, Chat as Message, DotsThreeVertical as MoreActions, Plus, ArrowsClockwise as RefreshDouble } from '@moc/ui/icons'
import { Page } from '@moc/ui/components/layout/page'
import { CollectionToolbar } from '@moc/ui/components/layout/collection-toolbar'
import { SegmentedControl } from '@moc/ui/components/controls/segmented-control'
import { Button } from '@moc/ui/components/controls/button'
import { Dropdown } from '@moc/ui/components/overlays/dropdown'
import { ResourceLoadError } from '@/components/feedback/resource-load-error'
import { ScheduledMessages } from '@/features/scheduled-messages/scheduled-messages'
import { useScheduledMessagesContext } from '@/features/scheduled-messages/scheduled-messages-context'
import { routes } from '../console-routes'

export function ScheduledMessagesScreen() {
    const { state, actions } = useScheduledMessagesContext()
    return <Page>
        <Page.Header className="landscape:gap-2">
            <Page.Heading className="landscape:flex-none"><Page.Title>Messages</Page.Title></Page.Heading>
            <Page.Controls className="landscape:ml-auto landscape:w-auto landscape:flex-nowrap landscape:[&>[data-ui-control]]:flex-none">
                <Button.Link icon={<Plus />} render={<Link to={`/${routes.scheduledMessageNew}`} onClick={actions.startMessage} />}>New message</Button.Link>
                <Dropdown placement="bottom-end">
                    <Dropdown.Trigger><Button.Icon variant="secondary" aria-label="More message actions" icon={<MoreActions />} disabled={state.busy} /></Dropdown.Trigger>
                    <Dropdown.Panel>
                        <Dropdown.Item onSelect={actions.reload} disabled={state.loading || state.busy}><RefreshDouble className="size-4" aria-hidden="true" />Refresh messages</Dropdown.Item>
                        <Dropdown.Item onSelect={actions.syncCommands} disabled={state.busy || state.loading}><Restart className="size-4" aria-hidden="true" />Sync Telegram commands</Dropdown.Item>
                    </Dropdown.Panel>
                </Dropdown>
            </Page.Controls>
        </Page.Header>
        <CollectionToolbar>
            <CollectionToolbar.Views>
                <SegmentedControl value={state.tab} onValueChange={actions.setTab}>
                    <SegmentedControl.Item value="upcoming" icon={<Message />} className="whitespace-nowrap">Upcoming</SegmentedControl.Item>
                    <SegmentedControl.Item value="history" icon={<ClockRotateRight />} className="whitespace-nowrap">History</SegmentedControl.Item>
                </SegmentedControl>
            </CollectionToolbar.Views>
        </CollectionToolbar>
        <Page.Content>{state.isInitialLoading ? <Page.ContentLoading /> : state.loadError ? <ResourceLoadError title="Couldn't load messages" error={state.loadError} onRetry={actions.reload} isRetrying={state.loading} /> : <>
            <ScheduledMessages.List />
        </>}</Page.Content>
    </Page>
}
