import { Calendar, MapPin, User } from '@moc/ui/icons'
import { ListItemCard } from '@moc/ui/components/display/list-item-card'
import type { VenueBooking } from '@moc/types/venues'
import { formatDateTimeRange } from '@moc/utils/date-format-range'

// Who booked, where and when. The phase and approval state live in the group
// or column around the row (and its Approve action), so they are not repeated.
export function VenueBookingItemContent({ booking }: { booking: VenueBooking }) {
    return (
        <ListItemCard.Root>
            <ListItemCard.Content>
                <ListItemCard.Title>{booking.title}</ListItemCard.Title>
                <ListItemCard.Meta>
                    <ListItemCard.MetaItem icon={<User />}>{booking.requestedBy}</ListItemCard.MetaItem>
                    <ListItemCard.MetaItem icon={<MapPin />}>{booking.venueName}</ListItemCard.MetaItem>
                    <ListItemCard.MetaItem icon={<Calendar />}>
                        {formatDateTimeRange(booking.startsAt, booking.endsAt)}
                    </ListItemCard.MetaItem>
                </ListItemCard.Meta>
            </ListItemCard.Content>
        </ListItemCard.Root>
    )
}
