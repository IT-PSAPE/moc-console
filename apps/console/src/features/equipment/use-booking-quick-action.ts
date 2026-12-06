import { useCallback, useState } from "react";
import { MocApiError } from "@moc/sdk/error";
import { formatBookingShortages, getBookingFulfillment, type Booking, type BookingFulfillmentLine } from "@moc/types/equipment";
import { useFeedback } from "@moc/ui/components/feedback/feedback-provider";
import { getErrorMessage } from "@moc/utils/get-error-message";
import { fetchBookingById } from "@/data/fetch-equipment";
import { approvePartialCheckout, updateBooking, updateBookingStatus } from "@/data/mutate-booking";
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

/** Performs the next lifecycle step, with explicit confirmation for a partial checkout. */
export function useBookingQuickAction({ booking, disabled, operation }: UseBookingQuickActionOptions) {
  const { toast } = useFeedback();
  const notifyUndo = useUndoNotification();
  const { currentWorkspaceId } = useWorkspace();
  const { actions: { syncBooking, removeBooking, refreshEquipment } } = useEquipment();
  const action = getBookingQuickAction(booking.status);
  const blockedReason = getBookingQuickActionBlock(action, booking);
  const canRun = action !== null && blockedReason === null && !disabled && Boolean(booking.updatedAt) && Boolean(currentWorkspaceId);
  const { shortages } = getBookingFulfillment(booking);
  const needsReview = action?.status === "checked_out" && shortages.length > 0;
  const [review, setReview] = useState<{ booking: Booking; workspaceId: string; shortages: BookingFulfillmentLine[] } | null>(null);
  const [reviewError, setReviewError] = useState<string>();
  const activeReview = review?.workspaceId === currentWorkspaceId && review.booking.id === booking.id ? review : null;

  const reviewLatest = useCallback(async (): Promise<void> => {
    if (!currentWorkspaceId) return;
    const latest = await fetchBookingById(booking.id, currentWorkspaceId).catch(() => null);
    if (latest) {
      syncBooking(latest);
      toast({ title: "Booking changed elsewhere", variant: "warning" });
    } else if (latest === undefined) {
      removeBooking(booking.id);
      toast({ title: "Booking no longer available", variant: "warning" });
    } else {
      toast({ title: "Couldn't refresh booking", description: "Open the booking again to review the latest equipment.", variant: "error" });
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

  const run = useCallback(async (target: Booking, partial?: BookingFulfillmentLine[]): Promise<boolean> => {
    if (!action || !canRun || !currentWorkspaceId || !target.updatedAt) return false;
    const expectedUpdatedAt = target.updatedAt;
    const succeeded = await operation.actions.run(async (signal) => {
      try {
        const saved = partial ? await approvePartialCheckout(target.id, expectedUpdatedAt, partial, currentWorkspaceId)
          : await updateBookingStatus(target.id, action.status, expectedUpdatedAt);
        if (signal.aborted) return false;
        syncBooking(saved);
        void refreshEquipment().catch(() => undefined);
        notifyUndo(partial ? "Checked out with missing equipment" : action.successTitle, function revert() { void undo(saved, target); }, saved.title);
        return true;
      } catch (error) {
        if (signal.aborted) return false;
        if (error instanceof MocApiError && ["stale_booking", "booking_handover_review_required", "booking_equipment_unavailable"].includes(error.code)) {
          setReview(null);
          await reviewLatest();
        } else {
          const description = getErrorMessage(error, "The booking could not be updated.");
          if (partial) setReviewError(description);
          else toast({ title: action.errorTitle, description, variant: "error" });
        }
        return false;
      }
    });
    return succeeded ?? false;
  }, [action, canRun, currentWorkspaceId, notifyUndo, operation.actions, refreshEquipment, reviewLatest, syncBooking, toast, undo]);

  async function request(): Promise<boolean> {
    if (!canRun || !currentWorkspaceId) return false;
    if (!needsReview) return run(booking);
    setReviewError(undefined);
    setReview({ booking, shortages, workspaceId: currentWorkspaceId });
    return false;
  }

  async function confirm(): Promise<void> {
    if (activeReview && await run(activeReview.booking, activeReview.shortages)) setReview(null);
  }

  function changeReviewOpen(open: boolean): void {
    if (!open && !operation.state.isPending) setReview(null);
  }

  const missing = activeReview && formatBookingShortages(activeReview.shortages);

  return {
    state: { action, blockedReason, isPending: operation.state.isPending, needsReview },
    meta: { canRun },
    actions: { run: request },
    reviewDialog: {
      open: Boolean(activeReview), title: "Confirm partial checkout", confirmLabel: "Check out available equipment",
      description: missing ? `Missing from this handover: ${missing}. Confirm that only the allocated items are leaving.` : "",
      isConfirming: operation.state.isPending, confirmDisabled: !canRun, errorText: reviewError, onOpenChange: changeReviewOpen, onConfirm: confirm,
    },
  };
}
