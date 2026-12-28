import { Check } from '@moc/ui/icons'
import { Button } from '@moc/ui/components/controls/button'
import { ActionRow } from '@moc/ui/components/display/action-row'
import type { VenueBooking } from '@moc/types/venues'
import { useVenueBookingRowApproval } from './use-venue-booking-row-approval'

/** Rendered only for bookings the member can approve, so no approval hooks run for other rows. */
export function VenueBookingRowAction({ booking }: { booking: VenueBooking }) {
    const { state, actions } = useVenueBookingRowApproval(booking)

    return (
        <ActionRow.Action>
            <Button size="sm" variant="secondary" icon={<Check />} aria-label={`Approve ${booking.title}`} onClick={actions.approve} disabled={state.isPending}>{state.isPending ? 'Approving…' : 'Approve'}</Button>
        </ActionRow.Action>
    )
}
