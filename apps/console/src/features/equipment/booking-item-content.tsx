import { Calendar, Cube as Box, User } from '@phosphor-icons/react'
import { ListItemCard } from '@moc/ui/components/display/list-item-card'
import type { Booking } from '@moc/types/equipment'
import { formatUtcIsoInBrowserTimeZone } from '@moc/utils/browser-date-time'

export function BookingItemContent({ booking }: { booking: Booking }) {
    const checkout = (booking.returnedDate && booking.actualCheckedOutAt) || booking.checkedOutDate
    const startsAt = formatUtcIsoInBrowserTimeZone(checkout)
    const endsAt = formatUtcIsoInBrowserTimeZone(booking.returnedDate ?? booking.expectedReturnAt)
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
                        {startsAt} → {endsAt}
                    </ListItemCard.MetaItem>
                    <ListItemCard.MetaItem icon={<Box />}>{itemCount} item{itemCount === 1 ? '' : 's'}</ListItemCard.MetaItem>
                </ListItemCard.Meta>
            </ListItemCard.Trailing>
        </ListItemCard.Root>
    )
}
