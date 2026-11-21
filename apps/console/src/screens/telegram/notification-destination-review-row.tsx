import type { NotifyDestination } from '@moc/types/streams'
import { Button } from '@moc/ui/components/controls/button'
import { ListItemCard } from '@moc/ui/components/display/list-item-card'
import { Paragraph } from '@moc/ui/components/display/text'
import { Spinner } from '@moc/ui/components/feedback/spinner'
import { NotifyDestinationField } from '@/features/streams/notify-destination-field'
import { useTelegramContext } from './telegram-context'
import type { NotificationDestinationReviewRow } from './use-notification-destination-reviews'

type NotificationDestinationReviewRowProps = { item: NotificationDestinationReviewRow }

export function NotificationDestinationReviewItem({ item }: NotificationDestinationReviewRowProps) {
  const { actions } = useTelegramContext()

  function changeDestinations(destinations: NotifyDestination[]): void { actions.destinationReviews.changeDestinations(item.id, destinations) }
  function resume(): void { void actions.destinationReviews.resume(item.id) }

  return (
    <ListItemCard.Root role="group" aria-label={item.title} className="items-start py-4">
      <ListItemCard.Content className="gap-2">
        <ListItemCard.Title className="whitespace-normal">{item.title}</ListItemCard.Title>
        <ListItemCard.Subtitle className="whitespace-normal">{item.eventLabel} · Previous destination: {item.destinationLabel}</ListItemCard.Subtitle>
        <Paragraph.xs className="text-tertiary">{item.blockedReason ?? item.reason}</Paragraph.xs>
        {item.canResume && <NotifyDestinationField value={item.destinations} onChange={changeDestinations} disabled={item.pending} required placeholder="Choose a current destination" hint={item.alreadySent ? 'This message was sent. Confirm its original destination for future updates.' : 'Choose one current group or topic to resume this notification.'} />}
        {item.error && <Paragraph.sm role="alert" className="text-error">{item.error}</Paragraph.sm>}
      </ListItemCard.Content>
      {item.canResume && <ListItemCard.Trailing>
        <Button variant="secondary" onClick={resume} disabled={item.resumeDisabled} aria-busy={item.pending || undefined}>
          {item.pending && <Spinner size="sm" />}
          {item.pending ? 'Resuming…' : item.error ? 'Retry resume' : 'Resume'}
        </Button>
      </ListItemCard.Trailing>}
    </ListItemCard.Root>
  )
}
