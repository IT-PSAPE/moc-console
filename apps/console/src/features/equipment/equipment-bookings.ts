import type { Booking } from "@moc/types/equipment";

/** Current and upcoming bookings that hold the item, earliest first. */
export function getEquipmentBookings(bookings: Booking[], equipmentId: string): Booking[] {
  return bookings
    .filter((booking) => (booking.status === "booked" || booking.status === "checked_out") && booking.items.some((item) => item.equipmentId === equipmentId))
    .sort((left, right) => Date.parse(left.checkedOutDate) - Date.parse(right.checkedOutDate));
}
