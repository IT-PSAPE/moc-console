import type { Booking } from "@moc/types/equipment";

/** The time staff act on next: collection for booked, expected return for checked out, otherwise when it ended. */
export function getBookingNextTime(booking: Pick<Booking, "status" | "checkedOutDate" | "expectedReturnAt" | "returnedDate">): number {
  const value = booking.status === "booked" ? booking.checkedOutDate : booking.status === "returned" ? booking.returnedDate ?? booking.expectedReturnAt : booking.expectedReturnAt;
  const time = Date.parse(value);
  return Number.isFinite(time) ? time : Number.POSITIVE_INFINITY;
}
