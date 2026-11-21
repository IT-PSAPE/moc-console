import { Button } from '@moc/ui/components/controls/button'
import { DividedList } from '@moc/ui/components/display/divided-list'
import { Section } from '@moc/ui/components/display/section'
import { Alert } from '@moc/ui/components/feedback/alert'
import { useTelegramContext } from './telegram-context'
import { NotificationDestinationReviewItem } from './notification-destination-review-row'
import type { NotificationDestinationReviewRow } from './use-notification-destination-reviews'

export function NotificationDestinationReviews() {
  const { state: { destinationReviews: state }, actions: { destinationReviews: actions }, meta } = useTelegramContext()

  function renderReview(item: NotificationDestinationReviewRow) { return <NotificationDestinationReviewItem key={item.id} item={item} /> }

  if (!meta.destinationReviews.visible) return null

  return (
    <Section aria-label="Notifications needing a destination">
      <Section.Header title="Notifications needing a destination" description="These older notifications are paused because their original destination could not be verified." />
      <Section.Body className="gap-3">
        {state.error && <Alert variant="error" title="Couldn't load paused notifications" description={state.error} action={<Button variant="secondary" size="sm" onClick={actions.retry} disabled={state.isLoading} aria-busy={state.isLoading || undefined}>{state.isLoading ? 'Retrying…' : 'Retry'}</Button>} />}
        {state.rows.length > 0 && <DividedList>{state.rows.map(renderReview)}</DividedList>}
        {meta.destinationReviews.hasMore && <Button variant="secondary" onClick={actions.loadMore} disabled={state.isLoading}>{state.isLoadingMore ? 'Loading…' : 'Load more notifications'}</Button>}
      </Section.Body>
    </Section>
  )
}
