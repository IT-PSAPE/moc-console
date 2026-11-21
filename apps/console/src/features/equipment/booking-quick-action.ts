import type { BookingStatus } from "@moc/types/equipment";

export type BookingQuickAction = {
  /** The status the one-tap action moves the booking to. */
  status: BookingStatus;
  label: string;
  successTitle: string;
  errorTitle: string;
};

const checkOut: BookingQuickAction = { status: "checked_out", label: "Check out", successTitle: "Checked out", errorTitle: "Failed to check out" };
const markReturned: BookingQuickAction = { status: "returned", label: "Mark returned", successTitle: "Marked returned", errorTitle: "Failed to mark returned" };

/** The next lifecycle step staff take from a booking's current status. */
export function getBookingQuickAction(status: BookingStatus): BookingQuickAction | null {
  if (status === "booked") return checkOut;
  if (status === "checked_out") return markReturned;
  return null;
}
