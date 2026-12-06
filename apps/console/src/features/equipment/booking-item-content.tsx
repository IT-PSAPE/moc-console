import type { ReactNode } from 'react'
import { Calendar, Cube as Box, User } from '@moc/ui/icons'
import { Badge } from '@moc/ui/components/display/badge'
import { ListItemCard } from '@moc/ui/components/display/list-item-card'
import type { Booking } from '@moc/types/equipment'
import { formatDateTimeRange } from '@moc/utils/date-format-range'
import { useBookingAttention } from './use-booking-attention'

/** Children render first in the trailing badges, for status the surrounding view does not already show. */
export function BookingItemContent({ booking, children }: { booking: Booking; children?: ReactNode }) {
    const checkout = (booking.returnedDate && booking.actualCheckedOutAt) || booking.checkedOutDate
    const period = formatDateTimeRange(checkout, booking.returnedDate ?? booking.expectedReturnAt)
    const itemCount = booking.items.length
    const attention = useBookingAttention(booking)

    return (
        <ListItemCard.Root>
            <ListItemCard.Content>
                <ListItemCard.Title>{booking.title}</ListItemCard.Title>
            </ListItemCard.Content>
            <ListItemCard.Trailing>
                {children}
                {attention && <Badge color="red" label={attention.label} />}
                <ListItemCard.Meta>
                    <ListItemCard.MetaItem icon={<User />}>{booking.bookedBy}</ListItemCard.MetaItem>
                    <ListItemCard.MetaItem icon={<Calendar />}>
                        {period}
                    </ListItemCard.MetaItem>
                    <ListItemCard.MetaItem icon={<Box />}>{itemCount} item{itemCount === 1 ? '' : 's'}</ListItemCard.MetaItem>
                </ListItemCard.Meta>
            </ListItemCard.Trailing>
        </ListItemCard.Root>
    )
}
