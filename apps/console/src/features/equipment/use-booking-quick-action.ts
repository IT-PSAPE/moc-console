import { useCallback } from "react";
import { MocApiError } from "@moc/sdk/error";
import type { Booking } from "@moc/types/equipment";
import { useFeedback } from "@moc/ui/components/feedback/feedback-provider";
import { getErrorMessage } from "@moc/utils/get-error-message";
import { fetchBookingById } from "@/data/fetch-equipment";
import { updateBookingStatus } from "@/data/mutate-booking";
import type { useExclusiveTask } from "@/hooks/use-exclusive-task";
import { useWorkspace } from "@/lib/workspace-context";
import { getBookingQuickAction } from "./booking-quick-action";
import { useEquipment } from "./equipment-provider";

type UseBookingQuickActionOptions = {
  booking: Booking;
  /** True while edits are unsaved, permission is missing or another operation is running. */
  disabled: boolean;
  operation: ReturnType<typeof useExclusiveTask>;
};

/** Saves the booking's next lifecycle step immediately through the status mutation the board uses. */
export function useBookingQuickAction({ booking, disabled, operation }: UseBookingQuickActionOptions) {
  const { toast } = useFeedback();
  const { currentWorkspaceId } = useWorkspace();
  const { actions: { syncBooking, removeBooking, refreshEquipment } } = useEquipment();
  const action = getBookingQuickAction(booking.status);
  const canRun = action !== null && !disabled && Boolean(booking.updatedAt) && Boolean(currentWorkspaceId);

  const reviewLatest = useCallback(async (): Promise<void> => {
    if (!currentWorkspaceId) return;
    const latest = await fetchBookingById(booking.id, currentWorkspaceId).catch(() => undefined);
    if (latest) {
      syncBooking(latest);
      toast({ title: "Booking changed elsewhere", variant: "warning" });
    } else {
      removeBooking(booking.id);
      toast({ title: "Booking no longer available", variant: "warning" });
    }
  }, [booking.id, currentWorkspaceId, removeBooking, syncBooking, toast]);

  const run = useCallback(async (): Promise<boolean> => {
    if (!action || !canRun) return false;
    const succeeded = await operation.actions.run(async (signal) => {
      try {
        const saved = await updateBookingStatus(booking.id, action.status, booking.updatedAt);
        if (signal.aborted) return false;
        syncBooking(saved);
        void refreshEquipment().catch(() => undefined);
        toast({ title: action.successTitle, description: saved.title, variant: "success" });
        return true;
      } catch (error) {
        if (signal.aborted) return false;
        if (error instanceof MocApiError && error.code === "stale_booking") await reviewLatest();
        else toast({ title: action.errorTitle, description: getErrorMessage(error, "The booking could not be updated."), variant: "error" });
        return false;
      }
    });
    return succeeded ?? false;
  }, [action, booking.id, booking.updatedAt, canRun, operation.actions, refreshEquipment, reviewLatest, syncBooking, toast]);

  return { state: { action, isPending: operation.state.isPending }, meta: { canRun }, actions: { run } };
}
