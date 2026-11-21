import { memo } from 'react'
import type { VenueBooking } from '@moc/types/venues'
import { ResponsiveDetailAction } from '@/features/responsive-detail-action'
import { routes } from '@/screens/console-routes'
import { VenueBookingItemContent } from './venue-booking-item-content'

type VenueBookingListRowProps = { booking: VenueBooking; onSelect: (value: VenueBooking) => void }

/** A list row that only re-renders when its own record changes, not when another record is selected. */
export const VenueBookingListRow = memo(function VenueBookingListRow({ booking, onSelect }: VenueBookingListRowProps) {
    function handleSelect() {
        onSelect(booking)
    }

    return (
        <ResponsiveDetailAction.Card mobileHref={`/${routes.venues}/${booking.id}`} onActivate={handleSelect}>
            <VenueBookingItemContent booking={booking} />
        </ResponsiveDetailAction.Card>
    )
})
