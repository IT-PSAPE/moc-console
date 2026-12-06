import type { VenueBooking } from "@moc/types/venues";

type DateRange = { start: string; end: string };
type BookingWindow = Pick<VenueBooking, "startsAt" | "endsAt">;

export function venueBookingWindowOverlapsDateRange(window: BookingWindow, range: DateRange): boolean {
  if (!range.start && !range.end) return true;

  const rangeStart = range.start ? new Date(`${range.start}T00:00:00.000`) : null;
  const rangeEnd = range.end ? new Date(`${range.end}T23:59:59.999`) : null;
  return (!rangeStart || new Date(window.endsAt) >= rangeStart) && (!rangeEnd || new Date(window.startsAt) <= rangeEnd);
}

export function venueBookingOverlapsDateRange(booking: VenueBooking, range: DateRange): boolean {
  const occurrences = booking.occurrences.length > 0 ? booking.occurrences : [booking];

  return occurrences.some((occurrence) => venueBookingWindowOverlapsDateRange(occurrence, range));
}
