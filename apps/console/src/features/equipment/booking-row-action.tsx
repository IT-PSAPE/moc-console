import type { Booking } from "@moc/types/equipment";
import { ActionRow } from "@moc/ui/components/display/action-row";
import { ConfirmationDialog } from "@moc/ui/components/overlays/confirmation-dialog";
import { BookingQuickActionButton } from "./booking-quick-action-button";
import { useBookingRowAction } from "./use-booking-row-action";

/** Rendered only for members who can update, so the lifecycle hooks never run for read-only rows. */
export function BookingRowAction({ booking }: { booking: Booking }) {
  const { state, actions, reviewDialog } = useBookingRowAction(booking);
  if (!state.action) return null;

  return (
    <ActionRow.Action>
      <BookingQuickActionButton variant="secondary" label={state.action.label} pendingLabel={state.action.pendingLabel} isPending={state.isPending} reason={state.blockedReason} aria-label={`${state.action.label} ${booking.title}`} disabled={state.isDisabled} onRun={actions.run} />
      <ConfirmationDialog {...reviewDialog} />
    </ActionRow.Action>
  );
}
