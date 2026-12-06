import type { ReactNode } from 'react'
import { Calendar, Hash as Hashtag, MapPin, User } from '@moc/ui/icons'
import { Badge } from '@moc/ui/components/display/badge'
import { ListItemCard } from '@moc/ui/components/display/list-item-card'
import type { VenueBooking } from '@moc/types/venues'
import { formatDateTimeRange } from '@moc/utils/date-format-range'
import { useVenueBookingStatus } from './use-venue-booking-status'

/** Add a phase property when the surrounding view needs to show it on the row. */
export function VenueBookingItemContent({ booking, children }: { booking: VenueBooking; children?: ReactNode }) {
    const { attention } = useVenueBookingStatus(booking)

    return (
        <ListItemCard.Root>
            <ListItemCard.Content>
                <ListItemCard.Title wrap>{booking.title}</ListItemCard.Title>
                <ListItemCard.Meta>
                    <ListItemCard.MetaItem wrap icon={<MapPin />}>{booking.venueName}</ListItemCard.MetaItem>
                    <ListItemCard.MetaItem wrap icon={<Calendar />}>
                        {formatDateTimeRange(booking.startsAt, booking.endsAt)}
                    </ListItemCard.MetaItem>
                    <ListItemCard.MetaItem wrap icon={<User />}>{booking.requestedBy}</ListItemCard.MetaItem>
                    <ListItemCard.MetaItem icon={<Hashtag />}>{booking.trackingCode}</ListItemCard.MetaItem>
                    {children}
                    {attention && <Badge color="red" label={attention.label} />}
                </ListItemCard.Meta>
            </ListItemCard.Content>
        </ListItemCard.Root>
    )
}
