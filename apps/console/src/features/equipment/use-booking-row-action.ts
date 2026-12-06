import type { Booking } from "@moc/types/equipment";
import { useExclusiveTask } from "@/hooks/use-exclusive-task";
import { useWorkspace } from "@/lib/workspace-context";
import { useBookingQuickAction } from "./use-booking-quick-action";

/** The booking's next step as a one-tap list-row action, locked per row while it saves. */
export function useBookingRowAction(booking: Booking) {
  const { currentWorkspaceId } = useWorkspace();
  const operation = useExclusiveTask(`${currentWorkspaceId ?? ""}:${booking.id}:row`);
  const quickAction = useBookingQuickAction({ booking, disabled: false, operation });
  const { action, blockedReason, isPending } = quickAction.state;

  return {
    state: { action, blockedReason, isPending, isDisabled: !quickAction.meta.canRun },
    actions: { run: quickAction.actions.run },
    reviewDialog: quickAction.reviewDialog,
  };
}
