import { Button } from '@moc/ui/components/controls/button'
import { Section } from '@moc/ui/components/display/section'
import { ScrollArea } from '@moc/ui/components/display/scroll-area'
import { ListItemCard } from '@moc/ui/components/display/list-item-card'
import { EmptyState } from '@moc/ui/components/feedback/empty-state'
import { RetryNotification } from '@moc/ui/components/feedback/retry-notification'
import { Skeleton } from '@moc/ui/components/feedback/skeleton'
import type { CommentView } from './discussion-types'
import { ItemCommentRow } from './item-comment-row'
import { ItemCommentComposer } from './item-comment-composer'
import { useItemDiscussionContext } from './item-discussion-context'

export function ItemComments() {
    const { state, actions, meta: { canComment, commentsScrollRef } } = useItemDiscussionContext()

    function renderComment(comment: CommentView) { return <ItemCommentRow key={comment.id} comment={comment} /> }

    function renderLoadingComment(index: number) {
        return (
            <ListItemCard.Root key={index} aria-hidden="true" className="items-start gap-y-1 px-0 py-0 landscape:px-0">
                <ListItemCard.Leading className="bg-transparent"><Skeleton className="size-full rounded-full" /></ListItemCard.Leading>
                <ListItemCard.Content className="basis-0 gap-1 pt-0.5">
                    <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5"><Skeleton className="h-3 w-28" /><Skeleton className="h-2.5 w-24" /></div>
                    <Skeleton className="h-3 w-full" />
                    <Skeleton className="h-3 w-3/4 max-w-full" />
                </ListItemCard.Content>
            </ListItemCard.Root>
        )
    }

    const loadingComments = [0, 1].map(renderLoadingComment)

    return (
        <Section.Body className="max-h-[min(34rem,70dvh)] min-h-52">
            <ScrollArea className="min-h-0 flex-1">
                <ScrollArea.Viewport ref={commentsScrollRef} className="max-h-[min(24rem,48dvh)]">
                    <ScrollArea.Content>
                        <Section.Body className="gap-5 pr-2 pb-4" aria-label="Comments" aria-busy={state.commentsLoading || undefined}>
                            {state.commentsLoading && <span role="status" className="sr-only">Loading comments</span>}
                            {state.commentsLoading && loadingComments}
                            {state.commentsError && state.comments.length > 0 && <RetryNotification title="Couldn't load comments" description={state.commentsError} onRetry={actions.refreshComments} isRetrying={state.commentsFetching} />}
                            {!state.commentsLoading && state.commentsError && !state.comments.length && <EmptyState title="Couldn't load comments" description={state.commentsError} action={<Button variant="secondary" onClick={actions.refreshComments} disabled={state.commentsFetching}>{state.commentsFetching ? 'Retrying…' : 'Retry'}</Button>} />}
                            {state.hasOlderComments && <Button variant="ghost" size="sm" className="self-start" onClick={actions.loadOlderComments} disabled={state.commentsFetching}>{state.commentsFetching ? 'Loading…' : 'Load older comments'}</Button>}
                            {state.comments.map(renderComment)}
                        </Section.Body>
                    </ScrollArea.Content>
                </ScrollArea.Viewport>
            </ScrollArea>
            {canComment && <Section className="sticky bottom-0 z-10 shrink-0 bg-primary pt-2"><ItemCommentComposer /></Section>}
        </Section.Body>
    )
}
