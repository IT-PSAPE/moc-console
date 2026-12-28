import { VenueBookingCancelModal } from "./venue-booking-cancel-modal";
import { VenueBookingRejectModal } from "./venue-booking-reject-modal";
import type { VenueBookingActions } from "./use-venue-booking-actions";

/** The two questions asked before a booking is cancelled or rejected. */
export function VenueBookingDialogs({ booking: { state, actions } }: { booking: VenueBookingActions }) {
  return (
    <>
      <VenueBookingCancelModal
        open={state.cancel.cancelTarget !== null}
        onCancel={actions.closeCancel}
        onConfirm={actions.confirmCancel}
        isCancelling={state.cancel.isSubmitting}
        needsRefresh={state.cancel.needsRefresh}
        error={state.cancel.error}
      />
      <VenueBookingRejectModal
        open={state.decision.rejectTarget !== null}
        isRejecting={state.decision.isSubmitting}
        needsRefresh={state.decision.needsRefresh}
        error={state.decision.error}
        onOpenChange={actions.changeRejectOpen}
        onConfirm={actions.confirmReject}
      />
    </>
  );
}
