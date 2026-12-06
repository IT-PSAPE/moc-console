import { Calendar, Cube as Box, User } from '@moc/ui/icons'
import { Badge } from '@moc/ui/components/display/badge'
import { ListItemCard } from '@moc/ui/components/display/list-item-card'
import { bookingStatusColor, bookingStatusLabel, type Booking } from '@moc/types/equipment'
import { useBookingRowProperties } from './use-booking-row-properties'

export function BookingItemContent({ booking }: { booking: Booking }) {
    const { period, itemsLabel, attentionLabel, shortageLabel } = useBookingRowProperties(booking)

    return (
        <ListItemCard.Root>
            <ListItemCard.Content>
                <ListItemCard.Title wrap>{booking.title}</ListItemCard.Title>
                <ListItemCard.Meta>
                    <ListItemCard.MetaItem wrap icon={<Calendar />}>
                        {period}
                    </ListItemCard.MetaItem>
                    <ListItemCard.MetaItem wrap icon={<User />}>{booking.bookedBy}</ListItemCard.MetaItem>
                    <ListItemCard.MetaItem icon={<Box />}>{itemsLabel}</ListItemCard.MetaItem>
                    <Badge color={bookingStatusColor[booking.status]} label={bookingStatusLabel[booking.status]} />
                    {attentionLabel && <Badge color="red" label={attentionLabel} />}
                    {shortageLabel && <Badge color="orange" label={shortageLabel} />}
                </ListItemCard.Meta>
            </ListItemCard.Content>
        </ListItemCard.Root>
    )
}
