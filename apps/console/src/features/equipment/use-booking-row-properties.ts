import { getBookingFulfillment, type Booking } from '@moc/types/equipment'
import { formatDateTimeRange } from '@moc/utils/date-format-range'
import { useBookingAttention } from './use-booking-attention'

type BookingRowProperties = {
    period: string
    itemsLabel: string
    attentionLabel: string | undefined
    shortageLabel: string | undefined
}

export function useBookingRowProperties(booking: Booking): BookingRowProperties {
    const attention = useBookingAttention(booking)
    const checkout = (booking.returnedDate && booking.actualCheckedOutAt) || booking.checkedOutDate
    const itemCount = booking.items.length
    const shortageCount = booking.status === 'booked' ? getBookingFulfillment(booking).shortageCount : 0

    return {
        period: formatDateTimeRange(checkout, booking.returnedDate ?? booking.expectedReturnAt),
        itemsLabel: `${itemCount} item${itemCount === 1 ? '' : 's'}`,
        attentionLabel: attention?.label,
        shortageLabel: shortageCount > 0 ? `${shortageCount} still needed` : undefined,
    }
}
