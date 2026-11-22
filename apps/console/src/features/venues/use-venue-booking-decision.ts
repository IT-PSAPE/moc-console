import { rejectVenueBooking } from "@/data/mutate-venue-bookings";
import { useVenueBookingApproval } from "./use-venue-booking-approval";
import { useVenueBookingConfirmation } from "./use-venue-booking-transition";

export function useVenueBookingDecision(surface = "board") {
    const rejection = useVenueBookingConfirmation(surface, {
        save: rejectVenueBooking,
        successTitle: "Booking rejected",
        errorTitle: "Failed to reject booking",
        errorMessage: "The booking could not be rejected.",
    });
    const approval = useVenueBookingApproval(surface);
    const { target, error, needsRefresh, isSubmitting } = rejection.state;

    return {
        state: { rejectTarget: target, error, needsRefresh, isSubmitting: isSubmitting || approval.isSubmitting },
        actions: { openRejectModal: rejection.actions.open, closeRejectModal: rejection.actions.close, confirmReject: rejection.actions.confirm, approveBooking: approval.run },
    };
}
