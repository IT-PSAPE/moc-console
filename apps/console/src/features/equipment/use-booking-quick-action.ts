import { useCallback } from "react";
import { MocApiError } from "@moc/sdk/error";
import type { Booking } from "@moc/types/equipment";
import { useFeedback } from "@moc/ui/components/feedback/feedback-provider";
import { getErrorMessage } from "@moc/utils/get-error-message";
import { fetchBookingById } from "@/data/fetch-equipment";
import { updateBooking, updateBookingStatus } from "@/data/mutate-booking";
import type { useExclusiveTask } from "@/hooks/use-exclusive-task";
import { useUndoNotification } from "@/hooks/use-undo-notification";
import { useWorkspace } from "@/lib/workspace-context";
import { EditableConflictError } from "@/utils/editable-conflict-error";
import { getBookingQuickAction, getBookingQuickActionBlock } from "./booking-quick-action";
import { useEquipment } from "./equipment-provider";

type UseBookingQuickActionOptions = {
  booking: Booking;
  /** True while edits are unsaved, permission is missing or another operation is running. */
  disabled: boolean;
  operation: ReturnType<typeof useExclusiveTask>;
};

/** Saves the booking's next lifecycle step immediately through the status mutation the board uses, with an Undo. */
export function useBookingQuickAction({ booking, disabled, operation }: UseBookingQuickActionOptions) {
  const { toast } = useFeedback();
  const notifyUndo = useUndoNotification();
  const { currentWorkspaceId } = useWorkspace();
  const { actions: { syncBooking, removeBooking, refreshEquipment } } = useEquipment();
  const action = getBookingQuickAction(booking.status);
  const blockedReason = getBookingQuickActionBlock(action, booking);
  const canRun = action !== null && blockedReason === null && !disabled && Boolean(booking.updatedAt) && Boolean(currentWorkspaceId);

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

  /** Restores the previous status through the editor's full update, which also clears a returned date and fails if the booking changed since. */
  const undo = useCallback(async (saved: Booking, previous: Booking): Promise<void> => {
    try {
      const reverted = await updateBooking({ ...saved, status: previous.status, returnedDate: previous.returnedDate });
      syncBooking(reverted);
      void refreshEquipment().catch(() => undefined);
    } catch (error) {
      if (error instanceof EditableConflictError) syncBooking(error.latest as Booking);
      toast({ title: "Couldn't undo", description: getErrorMessage(error, "The booking could not be restored."), variant: "error" });
    }
  }, [refreshEquipment, syncBooking, toast]);

  const run = useCallback(async (): Promise<boolean> => {
    if (!action || !canRun) return false;
    const succeeded = await operation.actions.run(async (signal) => {
      try {
        const saved = await updateBookingStatus(booking.id, action.status, booking.updatedAt);
        if (signal.aborted) return false;
        syncBooking(saved);
        void refreshEquipment().catch(() => undefined);
        notifyUndo(action.successTitle, function revert() { void undo(saved, booking); }, saved.title);
        return true;
      } catch (error) {
        if (signal.aborted) return false;
        if (error instanceof MocApiError && error.code === "stale_booking") await reviewLatest();
        else toast({ title: action.errorTitle, description: getErrorMessage(error, "The booking could not be updated."), variant: "error" });
        return false;
      }
    });
    return succeeded ?? false;
  }, [action, booking, canRun, notifyUndo, operation.actions, refreshEquipment, reviewLatest, syncBooking, toast, undo]);

  return { state: { action, blockedReason, isPending: operation.state.isPending }, meta: { canRun }, actions: { run } };
}
