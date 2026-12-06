import type { ReactNode } from 'react'
import { Calendar, Hash as Hashtag, User } from '@moc/ui/icons'
import { Badge } from '@moc/ui/components/display/badge'
import { ListItemCard } from '@moc/ui/components/display/list-item-card'
import type { VenueBooking } from '@moc/types/venues'
import { formatDateTimeRange } from '@moc/utils/date-format-range'
import { useVenueBookingStatus } from './use-venue-booking-status'

/** Children render first in the trailing badges, for status the surrounding view does not already show. */
export function VenueBookingItemContent({ booking, children }: { booking: VenueBooking; children?: ReactNode }) {
    const { attention } = useVenueBookingStatus(booking)

    return (
        <ListItemCard.Root>
            <ListItemCard.Content>
                <ListItemCard.Title>{booking.title}</ListItemCard.Title>
                <ListItemCard.Subtitle>{booking.venueDescription ? `${booking.venueName} · ${booking.venueDescription}` : booking.venueName}</ListItemCard.Subtitle>
            </ListItemCard.Content>
            <ListItemCard.Trailing>
                {children}
                {attention && <Badge color="red" label={attention.label} />}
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
