import { getBookingFulfillment, type Booking } from '@moc/types/equipment'
import { useCurrentTime } from '@moc/ui/hooks/use-current-time'
import { formatDateTimeRange } from '@moc/utils/date-format-range'
import { getAttentionReason } from '@/features/schedule/work-attention'
import { useBookingAttention } from './use-booking-attention'

type BookingRowIssue = { label: string; tone: 'error' | 'warning' }

type BookingRowProperties = {
    period: string
    itemsLabel: string
    issue: BookingRowIssue | undefined
}

function getShortageLabel(count: number): string {
    return `${count} item${count === 1 ? '' : 's'} still needed`
}

export function useBookingRowProperties(booking: Booking): BookingRowProperties {
    const attention = useBookingAttention(booking)
    const now = useCurrentTime()
    const checkout = (booking.returnedDate && booking.actualCheckedOutAt) || booking.checkedOutDate
    const itemCount = booking.items.length
    const shortageCount = booking.status === 'booked' ? getBookingFulfillment(booking).shortageCount : 0
    const attentionReason = attention ? getAttentionReason(attention, now) : undefined
    const shortageLabel = shortageCount > 0 ? getShortageLabel(shortageCount) : undefined
    const issueLabel = [attentionReason, shortageLabel].filter(Boolean).join(' · ')

    return {
        period: formatDateTimeRange(checkout, booking.returnedDate ?? booking.expectedReturnAt),
        itemsLabel: `${itemCount} item${itemCount === 1 ? '' : 's'}`,
        issue: issueLabel ? { label: issueLabel, tone: attention ? 'error' : 'warning' } : undefined,
    }
}
