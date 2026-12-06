import { approveVenueBooking, restoreVenueBooking } from "@/data/mutate-venue-bookings";
import { useVenueBookingImmediateAction } from "./use-venue-booking-transition";

/** Approves immediately and offers Undo, which restores the booking to awaiting approval. */
export function useVenueBookingApproval(surface: string) {
    return useVenueBookingImmediateAction(surface, {
        save: approveVenueBooking,
        successTitle: "Booking approved",
        errorTitle: "Failed to approve booking",
        errorMessage: "The booking could not be approved.",
        revert: restoreVenueBooking,
    });
}
