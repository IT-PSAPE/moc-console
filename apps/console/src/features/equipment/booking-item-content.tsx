import { Calendar, Cube as Box, User } from '@moc/ui/icons'
import { ListItemCard } from '@moc/ui/components/display/list-item-card'
import type { Booking } from '@moc/types/equipment'
import { useBookingRowProperties } from './use-booking-row-properties'

// The status lives in the group or column around the row, so the row only
// carries who, when and how much, plus an issue marker when something is wrong.
export function BookingItemContent({ booking }: { booking: Booking }) {
    const { period, itemsLabel, issue } = useBookingRowProperties(booking)

    return (
        <ListItemCard.Root>
            <ListItemCard.Content>
                <ListItemCard.TitleRow>
                    <ListItemCard.Title>{booking.title}</ListItemCard.Title>
                    {issue && <ListItemCard.Issue label={issue.label} tone={issue.tone} />}
                </ListItemCard.TitleRow>
                <ListItemCard.Meta>
                    <ListItemCard.MetaItem icon={<User />}>{booking.bookedBy}</ListItemCard.MetaItem>
                    <ListItemCard.MetaItem icon={<Calendar />}>{period}</ListItemCard.MetaItem>
                    <ListItemCard.MetaItem icon={<Box />}>{itemsLabel}</ListItemCard.MetaItem>
                </ListItemCard.Meta>
            </ListItemCard.Content>
        </ListItemCard.Root>
    )
}
