import type { VenueBooking } from "@moc/types/venues";
import { useVenueBookingCancel } from "./use-venue-booking-cancel";
import { useVenueBookingDecision } from "./use-venue-booking-decision";
import { useVenueBookingStatusFlags } from "./use-venue-booking-permissions";

/** Everything a member can do to one venue booking, for its side panel and its page. */
export function useVenueBookingActions(booking: VenueBooking, surface = booking.id) {
  const cancel = useVenueBookingCancel(surface);
  const decision = useVenueBookingDecision(surface);
  const flags = useVenueBookingStatusFlags(booking);

  function openCancel(): void { cancel.actions.openCancelModal(booking); }
  function confirmCancel(reason: string): void { void cancel.actions.confirmCancel(reason); }
  function restore(): void { void cancel.actions.restoreBooking(booking); }
  function approve(): void { void decision.actions.approveBooking(booking); }
  function openReject(): void { decision.actions.openRejectModal(booking); }
  function confirmReject(): void { void decision.actions.confirmReject(); }
  function changeRejectOpen(open: boolean): void { if (!open) decision.actions.closeRejectModal(); }

  return {
    state: { cancel: cancel.state, decision: decision.state },
    actions: { approve, changeRejectOpen, closeCancel: cancel.actions.closeCancelModal, confirmCancel, confirmReject, openCancel, openReject, restore },
    meta: { ...flags, isCancelled: booking.status === "cancelled" },
  };
}

export type VenueBookingActions = ReturnType<typeof useVenueBookingActions>;
