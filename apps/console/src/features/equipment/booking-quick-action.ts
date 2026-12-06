import type { Booking, BookingStatus } from "@moc/types/equipment";

export type BookingQuickAction = {
  /** The status the one-tap action moves the booking to. */
  status: BookingStatus;
  label: string;
  /** Shown on the control while the change saves. */
  pendingLabel: string;
  successTitle: string;
  errorTitle: string;
};

const checkOut: BookingQuickAction = { status: "checked_out", label: "Check out", pendingLabel: "Checking out…", successTitle: "Checked out", errorTitle: "Failed to check out" };
const markReturned: BookingQuickAction = { status: "returned", label: "Mark returned", pendingLabel: "Marking returned…", successTitle: "Marked returned", errorTitle: "Failed to mark returned" };

/** The next lifecycle step staff take from a booking's current status. */
export function getBookingQuickAction(status: BookingStatus): BookingQuickAction | null {
  if (status === "booked") return checkOut;
  if (status === "checked_out") return markReturned;
  return null;
}

/** Why the next step cannot run yet, or null when it can. A booking leaves the store only with equipment allocated. */
export function getBookingQuickActionBlock(action: BookingQuickAction | null, booking: Pick<Booking, "items">): string | null {
  if (action?.status !== "checked_out") return null;
  if (booking.items.length === 0) return "Allocate equipment first";
  return booking.items.some(item => item.unavailableForCheckout) ? "Remove equipment under maintenance before checkout" : null;
}
