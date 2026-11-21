import { cancelVenueBooking, restoreVenueBooking } from "@/data/mutate-venue-bookings";
import { useVenueBookingConfirmation, useVenueBookingImmediateAction } from "./use-venue-booking-transition";

export function useVenueBookingCancel(surface = "board") {
    const cancellation = useVenueBookingConfirmation(surface, {
        save: cancelVenueBooking,
        successTitle: "Booking cancelled",
        errorTitle: "Failed to cancel booking",
        errorMessage: "The booking could not be cancelled.",
    });
    const restore = useVenueBookingImmediateAction(surface, {
        save: restoreVenueBooking,
        successTitle: "Booking restored",
        errorTitle: "Could not restore booking",
        errorMessage: "The booking could not be restored.",
    });
    const { target, error, needsRefresh, isSubmitting } = cancellation.state;

    return {
        state: { cancelTarget: target, error, needsRefresh, isSubmitting: isSubmitting || restore.isSubmitting },
        actions: { openCancelModal: cancellation.actions.open, closeCancelModal: cancellation.actions.close, confirmCancel: cancellation.actions.confirm, restoreBooking: restore.run },
    };
}
