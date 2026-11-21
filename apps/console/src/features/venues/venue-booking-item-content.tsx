import { Calendar, Hash as Hashtag, User } from '@moc/ui/icons'
import { ListItemCard } from '@moc/ui/components/display/list-item-card'
import type { VenueBooking } from '@moc/types/venues'
import { formatDateTimeRange } from '@moc/utils/date-format-range'

export function VenueBookingItemContent({ booking }: { booking: VenueBooking }) {
    return (
        <ListItemCard.Root>
            <ListItemCard.Content>
                <ListItemCard.Title>{booking.title}</ListItemCard.Title>
                <ListItemCard.Subtitle>{booking.venueDescription ? `${booking.venueName} · ${booking.venueDescription}` : booking.venueName}</ListItemCard.Subtitle>
            </ListItemCard.Content>
            <ListItemCard.Trailing>
                <ListItemCard.Meta>
                    <ListItemCard.MetaItem icon={<Calendar />}>
                        {formatDateTimeRange(booking.startsAt, booking.endsAt)}
                    </ListItemCard.MetaItem>
                    <ListItemCard.MetaItem icon={<User />}>{booking.requestedBy}</ListItemCard.MetaItem>
                    <ListItemCard.MetaItem icon={<Hashtag />}>{booking.trackingCode}</ListItemCard.MetaItem>
                </ListItemCard.Meta>
            </ListItemCard.Trailing>
        </ListItemCard.Root>
    )
}
