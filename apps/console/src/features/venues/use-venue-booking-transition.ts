import { useExclusiveTask } from "@/hooks/use-exclusive-task";
import { useUndoNotification } from "@/hooks/use-undo-notification";
import { useWorkspace } from "@/lib/workspace-context";
import { MocApiError } from "@moc/sdk/error";
import type { VenueBooking } from "@moc/types/venues";
import { useFeedback } from "@moc/ui/components/feedback/feedback-provider";
import { getErrorMessage } from "@moc/utils/get-error-message";
import { useState } from "react";
import { useVenueBookingPermissions } from "./use-venue-booking-permissions";
import { useVenueBookings } from "./venue-bookings-provider";

type Transition<Args extends unknown[]> = {
    save: (booking: VenueBooking, ...args: Args) => Promise<VenueBooking>;
    successTitle: string;
    errorTitle: string;
    errorMessage: string;
};

/** An immediate transition may offer Undo by saving the booking back to where it was. */
type ImmediateTransition = Transition<[]> & { revert?: (booking: VenueBooking) => Promise<VenueBooking> };

function requiresReview(error: unknown): boolean {
    return error instanceof MocApiError && (error.code === "stale_venue_booking" || error.status === 404);
}

function useTransitionContext(surface: string) {
    const { currentWorkspaceId } = useWorkspace();
    const { canUpdate } = useVenueBookingPermissions();
    const { actions: { syncVenueBooking, refreshVenueBooking } } = useVenueBookings();
    const { toast } = useFeedback();
    const notifyUndo = useUndoNotification();
    const scope = `${currentWorkspaceId}:${surface}`;
    const task = useExclusiveTask(scope);

    function canAct(booking: VenueBooking): boolean {
        return canUpdate && booking.workspaceId === currentWorkspaceId;
    }

    async function refresh(booking: VenueBooking, signal: AbortSignal): Promise<void> {
        const found = await refreshVenueBooking(booking.id, signal);
        signal.throwIfAborted();
        toast(found
            ? { title: "Latest booking details loaded", description: "Review the details before deciding again.", variant: "warning" }
            : { title: "Booking no longer available", variant: "warning" });
    }

    async function undo(updated: VenueBooking, revert: (booking: VenueBooking) => Promise<VenueBooking>): Promise<void> {
        try {
            syncVenueBooking(await revert(updated));
        } catch (error) {
            toast({ title: "Couldn't undo", description: getErrorMessage(error, "The booking could not be restored."), variant: "error" });
            if (requiresReview(error)) await refreshVenueBooking(updated.id, new AbortController().signal).catch(() => undefined);
        }
    }

    async function publish(command: Promise<VenueBooking>, signal: AbortSignal, successTitle: string, revert?: (booking: VenueBooking) => Promise<VenueBooking>): Promise<void> {
        const updated = await command;
        signal.throwIfAborted();
        syncVenueBooking(updated);
        if (!revert) {
            toast({ title: successTitle, variant: "success" });
            return;
        }
        notifyUndo(successTitle, function revertTransition() { void undo(updated, revert); }, updated.title);
    }

    return { scope, task, canAct, publish, refresh, toast };
}

type Confirmation = {
    scope: string;
    booking: VenueBooking;
    needsRefresh: boolean;
    error: { title: string; description: string } | null;
};

export function useVenueBookingConfirmation<Args extends unknown[]>(surface: string, { save, successTitle, errorTitle, errorMessage }: Transition<Args>) {
    const { scope, task, canAct, publish, refresh } = useTransitionContext(surface);
    const [confirmation, setConfirmation] = useState<Confirmation | null>(null);
    const current = confirmation?.scope === scope ? confirmation : null;
    if (confirmation && !current) setConfirmation(null);

    function open(booking: VenueBooking): void {
        if (canAct(booking) && !task.state.isPending && !current) {
            setConfirmation({ scope, booking, needsRefresh: false, error: null });
        }
    }

    function close(): void {
        if (!task.state.isPending) setConfirmation(null);
    }

    async function confirm(...args: Args): Promise<void> {
        if (!current || !canAct(current.booking)) return;
        const { booking, needsRefresh } = current;
        setConfirmation({ ...current, error: null });
        await task.actions.run(async signal => {
            try {
                if (needsRefresh) {
                    await refresh(booking, signal);
                } else {
                    await publish(save(booking, ...args), signal, successTitle);
                }
                signal.throwIfAborted();
                setConfirmation(null);
            } catch (error) {
                if (signal.aborted) return;
                setConfirmation({
                    ...current,
                    needsRefresh: needsRefresh || requiresReview(error),
                    error: {
                        title: needsRefresh ? "Couldn't refresh booking" : errorTitle,
                        description: getErrorMessage(error, needsRefresh ? "The latest booking details could not be loaded." : errorMessage),
                    },
                });
            }
        });
    }

    return {
        state: { target: current?.booking ?? null, isSubmitting: task.state.isPending, needsRefresh: current?.needsRefresh ?? false, error: current?.error ?? null },
        actions: { open, close, confirm },
    };
}

export function useVenueBookingImmediateAction(surface: string, { save, successTitle, errorTitle, errorMessage, revert }: ImmediateTransition) {
    const { task, canAct, publish, refresh, toast } = useTransitionContext(surface);

    async function run(booking: VenueBooking): Promise<boolean> {
        if (!canAct(booking)) return false;
        const succeeded = await task.actions.run(async signal => {
            try {
                await publish(save(booking), signal, successTitle, revert);
                return true;
            } catch (error) {
                if (signal.aborted) return false;
                if (requiresReview(error)) {
                    try {
                        await refresh(booking, signal);
                    } catch (refreshError) {
                        if (!signal.aborted) toast({ title: "Couldn't refresh booking", description: getErrorMessage(refreshError, "The latest booking details could not be loaded."), variant: "error" });
                    }
                } else {
                    toast({ title: errorTitle, description: getErrorMessage(error, errorMessage), variant: "error" });
                }
                return false;
            }
        });
        return succeeded ?? false;
    }

    return { isSubmitting: task.state.isPending, run };
}
