import { Calendar, Cube as Box, User } from '@moc/ui/icons'
import { ListItemCard } from '@moc/ui/components/display/list-item-card'
import type { Booking } from '@moc/types/equipment'
import { formatDateTimeRange } from '@moc/utils/date-format-range'

export function BookingItemContent({ booking }: { booking: Booking }) {
    const checkout = (booking.returnedDate && booking.actualCheckedOutAt) || booking.checkedOutDate
    const period = formatDateTimeRange(checkout, booking.returnedDate ?? booking.expectedReturnAt)
    const itemCount = booking.items.length

    return (
        <ListItemCard.Root>
            <ListItemCard.Content>
                <ListItemCard.Title>{booking.title}</ListItemCard.Title>
            </ListItemCard.Content>
            <ListItemCard.Trailing>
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
