import { fetchBookingById } from "@/data/fetch-equipment"
import { updateBookingStatus } from "@/data/mutate-booking"
import { useKanbanStatusChange } from "@/hooks/use-kanban-status-change"
import { useDetailLinkState } from "@/hooks/use-detail-return"
import type { Booking, BookingStatus } from "@moc/types/equipment"
import { bookingStatusLabel, getBookingFulfillment } from "@moc/types/equipment"
import { useNavigate } from "react-router-dom"
import type { DragEndEvent } from "@dnd-kit/core"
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
  const navigate = useNavigate()
  const linkState = useDetailLinkState()

  const drag = useKanbanStatusChange<Booking, BookingStatus>({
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

  async function handleDragEnd(event: DragEndEvent): Promise<void> {
    const booking = drag.state.activeItem ?? event.active.data.current?.booking as Booking | undefined
    if (booking?.status === "booked" && event.over?.id === "checked_out") {
      const { shortageCount, unavailableCount } = getBookingFulfillment(booking)
      if (shortageCount || unavailableCount || booking.items.length === 0) {
        await drag.actions.handleDragEnd({ ...event, over: null })
        navigate(`/bookings/${booking.id}`, { state: linkState })
        return
      }
    }
    await drag.actions.handleDragEnd(event)
  }

  return { state: drag.state, actions: { ...drag.actions, handleDragEnd } }
}
