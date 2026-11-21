import { memo } from 'react'
import type { Booking } from '@moc/types/equipment'
import { ResponsiveDetailAction } from '@/features/responsive-detail-action'
import { routes } from '@/screens/console-routes'
import { BookingItemContent } from './booking-item-content'

type BookingListRowProps = { booking: Booking; onSelect: (value: Booking) => void }

/** A list row that only re-renders when its own record changes, not when another record is selected. */
export const BookingListRow = memo(function BookingListRow({ booking, onSelect }: BookingListRowProps) {
    function handleSelect() {
        onSelect(booking)
    }

    return (
        <ResponsiveDetailAction.Card mobileHref={`/${routes.bookings}/${booking.id}`} onActivate={handleSelect}>
            <BookingItemContent booking={booking} />
        </ResponsiveDetailAction.Card>
    )
})
