import { Pulse as Activity, Calendar, ChatText, Copy, DotsThreeVertical as MoreVert, ArrowCounterClockwise as Undo, PaperPlaneRight as SendDiagonal, Trash } from '@moc/ui/icons'
import { Button } from '@moc/ui/components/controls/button'
import { ListItemCard } from '@moc/ui/components/display/list-item-card'
import { DividedList } from '@moc/ui/components/display/divided-list'
import { Decision } from '@moc/ui/components/display/decision'
import { RetryNotification } from '@moc/ui/components/feedback/retry-notification'
import { LoadingSpinner } from '@moc/ui/components/feedback/spinner'
import { EmptyState } from '@moc/ui/components/feedback/empty-state'
import { Dropdown } from '@moc/ui/components/overlays/dropdown'
import type { ScheduledOccurrence } from '@moc/notifications'
import { useScheduledMessagesContext } from '../scheduled-messages-context'

// The Upcoming and History tabs already say whether a message is waiting or
// done, and a failed delivery is the row's issue marker. Only the states the
// tabs don't explain stay on the row.
const occurrenceStateNotes: Partial<Record<ScheduledOccurrence['state'], string>> = {
    sending: 'Sending',
    cancelled: 'Cancelled',
}

export function ScheduledOccurrenceList() {
    const { state, actions, meta } = useScheduledMessagesContext()

    function renderOccurrence(occurrence: (typeof meta.occurrences)[number]) {
        const stateNote = occurrence.legacy_closed ? 'Legacy closed' : occurrenceStateNotes[occurrence.state]
        const accessibleLabel = `${occurrence.canManage ? 'Manage' : 'View'} ${occurrence.label}${occurrence.issue ? `, ${occurrence.issue.label}` : ''}`
        const typeLabel = occurrence.post_role === 'follow_up' ? 'Attendance' : occurrence.message_type === 'attendance' ? 'Pre-attendance' : 'Announcement'

        function openMessage() {
            if (occurrence.canManage) actions.selectOccurrence(occurrence.id)
            else actions.viewHistory(occurrence.id)
        }
        function openActivity() { actions.viewHistory(occurrence.id) }
        function rescheduleMessage() { actions.rescheduleOccurrence(occurrence.id) }
        function sendMessage() { actions.requestSend(occurrence.id) }
        function resendMessage() { actions.requestResend(occurrence.id) }
        function duplicateMessage() { actions.duplicateMessage(occurrence.id) }
        function deleteMessage() { actions.requestDelete(occurrence.id) }

        return <ListItemCard.Root key={occurrence.id} className="flex-wrap">
            <ListItemCard.Content className="w-auto flex-1 portrait:w-full portrait:flex-none">
                <Button.Unstyled aria-label={accessibleLabel} onClick={openMessage} className="flex w-full min-w-0 flex-col items-start justify-center gap-0.5 rounded-sm text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-border-brand">
                    <ListItemCard.TitleRow className="max-w-full">
                        <ListItemCard.Title title={occurrence.label}>{occurrence.label}</ListItemCard.Title>
                        {occurrence.issue && <ListItemCard.Issue label={occurrence.issue.label} tone={occurrence.issue.tone} />}
                    </ListItemCard.TitleRow>
                    <ListItemCard.Meta>
                        <ListItemCard.MetaItem icon={<Calendar />}>{occurrence.sendOnLabel}</ListItemCard.MetaItem>
                        <ListItemCard.MetaItem icon={<ChatText />}>{typeLabel}</ListItemCard.MetaItem>
                        {stateNote && <ListItemCard.MetaItem icon={<SendDiagonal />}>{stateNote}</ListItemCard.MetaItem>}
                    </ListItemCard.Meta>
                </Button.Unstyled>
            </ListItemCard.Content>
            <ListItemCard.Trailing className="ml-auto gap-2">
                <Dropdown placement="bottom-end">
                    <Dropdown.Trigger><Button.Icon aria-label={`More actions for ${occurrence.label}`} variant="ghost" size="sm" icon={<MoreVert />} disabled={state.busy} /></Dropdown.Trigger>
                    <Dropdown.Panel>
                        <Dropdown.Item onSelect={openActivity}><Activity className="size-4" aria-hidden="true" />Activity</Dropdown.Item>
                        {occurrence.canReschedule ? <Dropdown.Item onSelect={rescheduleMessage}><Calendar className="size-4" aria-hidden="true" />Reschedule</Dropdown.Item> : null}
                        {occurrence.canSend ? <Dropdown.Item onSelect={sendMessage}><SendDiagonal className="size-4" aria-hidden="true" />Send now</Dropdown.Item> : null}
                        {occurrence.canResend ? <Dropdown.Item onSelect={resendMessage}><Undo className="size-4" aria-hidden="true" />Resend</Dropdown.Item> : null}
                        {occurrence.canDuplicate ? <Dropdown.Item onSelect={duplicateMessage}><Copy className="size-4" aria-hidden="true" />Duplicate</Dropdown.Item> : null}
                        <Dropdown.Separator />
                        <Dropdown.Item onSelect={deleteMessage} disabled={state.busy || !occurrence.canDelete}><Trash className="size-4 text-error" aria-hidden="true" /><span className="text-error">Delete</span></Dropdown.Item>
                    </Dropdown.Panel>
                </Dropdown>
            </ListItemCard.Trailing>
        </ListItemCard.Root>
    }

    if (meta.occurrenceLoading) return <LoadingSpinner />
    const isHistory = state.tab === 'history'
    const title = isHistory ? 'No message history' : 'No upcoming messages'
    return <Decision value={meta.occurrences}>
        <Decision.Empty><EmptyState icon={<Activity />} title={title} /></Decision.Empty>
        <Decision.Data>
            <DividedList>{meta.occurrences.map(renderOccurrence)}</DividedList>
            {state.historyPageError ? <RetryNotification title="Couldn't load older messages" description={state.historyPageError} onRetry={actions.loadMoreHistory} isRetrying={state.historyLoadingMore} /> : null}
            {meta.hasMoreHistory ? <Button variant="secondary" onClick={actions.loadMoreHistory} disabled={state.historyLoadingMore}>{state.historyLoadingMore ? 'Loading…' : 'Load more'}</Button> : null}
        </Decision.Data>
    </Decision>
}
