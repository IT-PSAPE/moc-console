import { fetchBookingById } from "@/data/fetch-equipment"
import { updateBookingStatus } from "@/data/mutate-booking"
import { useKanbanStatusChange } from "@/hooks/use-kanban-status-change"
import type { Booking, BookingStatus } from "@moc/types/equipment"
import { bookingStatusLabel } from "@moc/types/equipment"
import { useEquipment } from "./equipment-provider"

function getBookingStatus(booking: Booking) {
  return booking.status
}

function setBookingStatus(booking: Booking, status: BookingStatus): Booking {
  return { ...booking, status }
}

function getBookingStatusLabel(status: BookingStatus) {
  return bookingStatusLabel[status]
}

export function useBookingKanbanStatusChange() {
  const { actions: { refreshEquipment, syncBooking, removeBooking } } = useEquipment()

  return useKanbanStatusChange<Booking, BookingStatus>({
    dataKey: "booking",
    resources: ["bookings", "equipment"],
    getStatus: getBookingStatus,
    setStatus: setBookingStatus,
    sync: syncBooking,
    requiresVersion: true,
    persist: updateBookingStatus,
    read: fetchBookingById,
    remove: removeBooking,
    onPersist: refreshEquipment,
    statusLabel: getBookingStatusLabel,
    errorMessage: "The booking status could not be updated.",
  })
}
