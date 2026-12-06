import { Button } from '@moc/ui/components/controls/button'
import { Section } from '@moc/ui/components/display/section'
import { ScrollArea } from '@moc/ui/components/display/scroll-area'
import { Label, Paragraph } from '@moc/ui/components/display/text'
import { Timeline } from '@moc/ui/components/display/timeline'
import { EmptyState } from '@moc/ui/components/feedback/empty-state'
import { RetryNotification } from '@moc/ui/components/feedback/retry-notification'
import { Skeleton } from '@moc/ui/components/feedback/skeleton'
import type { ActivityGroupView, ActivityView } from './discussion-types'
import { useItemDiscussionContext } from './item-discussion-context'
import { ItemActivityRow } from './item-activity-row'

export function ItemActivityList() {
    const { state, actions } = useItemDiscussionContext()

    function renderGroup(group: ActivityGroupView) {
        return <Section key={group.key}><Label.xs className="mb-4 block text-tertiary">{group.label}</Label.xs><Timeline.Root>{group.items.map(renderActivity)}</Timeline.Root></Section>
    }

    function renderActivity(activity: ActivityView) { return <ItemActivityRow key={activity.id} activity={activity} /> }

    function renderLoadingActivity(index: number) {
        return (
            <Timeline.Item key={index} aria-hidden="true">
                <Timeline.Marker className="overflow-hidden bg-transparent"><Skeleton className="size-full rounded-full" /></Timeline.Marker>
                <Timeline.Content>
                    <div className="flex flex-wrap items-baseline gap-1.5"><Skeleton className="h-3 w-24" /><Skeleton className="h-3 w-36" /></div>
                    <Skeleton className="h-2.5 w-24" />
                </Timeline.Content>
            </Timeline.Item>
        )
    }

    const loadingActivity = (
        <Section aria-hidden="true">
            <Skeleton className="mb-4 h-3 w-24" />
            <Timeline.Root>{[0, 1].map(renderLoadingActivity)}</Timeline.Root>
        </Section>
    )

    return (
        <ScrollArea className="max-h-[min(34rem,70dvh)]">
            <ScrollArea.Viewport className="max-h-[min(34rem,70dvh)]">
                <ScrollArea.Content>
                    <Section.Body className="gap-6 pr-2 pb-2" aria-busy={state.activityLoading || undefined}>
                        {state.activityLoading && <span role="status" className="sr-only">Loading activity</span>}
                        {state.activityLoading && loadingActivity}
                        {state.activityError && state.activityGroups.length > 0 && <RetryNotification title="Couldn't load activity" description={state.activityError} onRetry={actions.refreshActivity} isRetrying={state.activityFetching} />}
                        {state.activityGroups.map(renderGroup)}
                        {!state.activityLoading && state.activityError && !state.activityGroups.length && <EmptyState title="Couldn't load activity" description={state.activityError} action={<Button variant="secondary" onClick={actions.refreshActivity} disabled={state.activityFetching}>{state.activityFetching ? 'Retrying…' : 'Retry'}</Button>} />}
                        {!state.activityLoading && !state.activityError && !state.activityGroups.length && <Paragraph.sm className="py-3 text-tertiary">No recorded changes.</Paragraph.sm>}
                        {state.hasMoreActivity && <Button variant="ghost" size="sm" className="self-start" onClick={actions.loadMoreActivity} disabled={state.activityFetching}>{state.activityFetching ? 'Loading…' : 'Load earlier activity'}</Button>}
                    </Section.Body>
                </ScrollArea.Content>
            </ScrollArea.Viewport>
        </ScrollArea>
    )
}
