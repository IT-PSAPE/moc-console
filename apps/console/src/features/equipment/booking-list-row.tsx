import { memo } from 'react'
import { bookingStatusColor, bookingStatusLabel, type Booking } from '@moc/types/equipment'
import { Badge } from '@moc/ui/components/display/badge'
import { ActionRow } from '@moc/ui/components/display/action-row'
import { ResponsiveDetailAction } from '@/features/responsive-detail-action'
import { useWorkspace } from '@/lib/workspace-context'
import { routes } from '@/screens/console-routes'
import { BookingItemContent } from './booking-item-content'
import { BookingRowAction } from './booking-row-action'
import { getBookingQuickAction } from './booking-quick-action'

type BookingListRowProps = { booking: Booking; onSelect: (value: Booking) => void }

/** A list row that only re-renders when its own record changes, not when another record is selected. */
export const BookingListRow = memo(function BookingListRow({ booking, onSelect }: BookingListRowProps) {
    const { role } = useWorkspace()
    const hasAction = role?.can_update === true && getBookingQuickAction(booking.status) !== null

    function handleSelect() {
        onSelect(booking)
    }

    return (
        <ActionRow.Root>
            <ActionRow.Main>
                <ResponsiveDetailAction.Card mobileHref={`/${routes.bookings}/${booking.id}`} onActivate={handleSelect}>
                    <BookingItemContent booking={booking}>
                        <Badge color={bookingStatusColor[booking.status]} label={bookingStatusLabel[booking.status]} />
                    </BookingItemContent>
                </ResponsiveDetailAction.Card>
            </ActionRow.Main>
            {hasAction && <BookingRowAction booking={booking} />}
        </ActionRow.Root>
    )
})
