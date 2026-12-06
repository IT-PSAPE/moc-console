import { useEffect } from "react"
import { useEquipment } from "@/features/equipment/equipment-provider"
import { useBookingFilters } from "@/features/equipment/use-booking-filters"
import { useViewQuery } from "@/hooks/use-view-query"
import { useIsLandscape } from "@moc/ui/hooks/use-is-landscape"
import type { Booking } from "@moc/types/equipment"
import { useListDetailSelection } from "@/hooks/use-list-detail-selection"

const bookingViews = ["list", "kanban"] as const

export function useBookingsScreen() {
  const {
    state: { bookings, isInitialLoadingBookings, bookingsError },
    actions: { loadBookings, loadEquipment, retryBookings },
  } = useEquipment()
  const [activeView, setView] = useViewQuery(bookingViews, "list", "view", true)
  const isLandscape = useIsLandscape()
  const filters = useBookingFilters(bookings)
  const detail = useListDetailSelection<Booking>(bookings, { isLoading: isInitialLoadingBookings })
  const { close: closeDetail, select: selectBooking } = detail.actions

  useEffect(() => {
    void loadBookings()
    void loadEquipment()
  }, [loadBookings, loadEquipment])

  useEffect(() => {
    if (activeView !== "list") closeDetail()
  }, [activeView, closeDetail])

  function changeView(value: string) {
    setView(value)
  }

  return {
    state: { detailOpen: detail.state.isOpen, selectedBooking: detail.state.selectedItem },
    actions: { changeView, closeDetail, selectBooking, retry: retryBookings },
    meta: {
      filters,
      isFiltered: filters.hasResultFilters || bookings.length > 0,
      emptyHidden: filters.hidesByDefault ? { title: "No active bookings", onShowAll: filters.showAll } : undefined,
      isInitialLoading: isInitialLoadingBookings,
      isLandscape,
      activeView,
      error: bookingsError,
    },
  }
}
