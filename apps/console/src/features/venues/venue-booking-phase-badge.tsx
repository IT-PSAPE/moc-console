import { Badge } from '@moc/ui/components/display/badge'
import type { VenueBooking } from '@moc/types/venues'
import { venueBookingPhaseColor, venueBookingPhaseLabel } from '@moc/types/venues'
import { useVenueBookingStatus } from './use-venue-booking-status'

/** The booking's phase in the same label and colour as its board column. */
export function VenueBookingPhaseBadge({ booking }: { booking: VenueBooking }) {
    const { phase } = useVenueBookingStatus(booking)
    return <Badge color={venueBookingPhaseColor[phase]} label={venueBookingPhaseLabel[phase]} />
}
