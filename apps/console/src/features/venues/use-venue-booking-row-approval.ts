import type { VenueBooking } from "@moc/types/venues";
import { useVenueBookingApproval } from "./use-venue-booking-approval";

/** Approves one booking from its list row, locked per row while it saves. */
export function useVenueBookingRowApproval(booking: VenueBooking) {
    const approval = useVenueBookingApproval(`row:${booking.id}`);

    function approve(): void {
        void approval.run(booking);
    }

    return { state: { isPending: approval.isSubmitting }, actions: { approve } };
}
