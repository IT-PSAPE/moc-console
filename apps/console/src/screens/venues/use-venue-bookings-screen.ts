import { useEffect } from "react"
import { useVenueBookingFilters } from "@/features/venues/use-venue-booking-filters"
import { useVenueBookings } from "@/features/venues/venue-bookings-provider"
import { useViewQuery } from "@/hooks/use-view-query"
import { useIsLandscape } from "@moc/ui/hooks/use-is-landscape"
import type { VenueBooking } from "@moc/types/venues"
import { useListDetailSelection } from "@/hooks/use-list-detail-selection"

const venueBookingViews = ["list", "kanban", "calendar"] as const

export function useVenueBookingsScreen() {
  const [view, setView] = useViewQuery(venueBookingViews, "list")
  const isLandscape = useIsLandscape()
  const activeView = isLandscape && view === "kanban" ? "list" : view
  const {
    state: { bookings, isInitialLoading, error },
    actions: { loadBookings, retryBookings },
  } = useVenueBookings()
  const filters = useVenueBookingFilters(bookings)
  const detail = useListDetailSelection<VenueBooking>(bookings, { isLoading: isInitialLoading })
  const { close: closeDetail, select: selectBooking } = detail.actions

  useEffect(() => {
    void loadBookings()
  }, [loadBookings])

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
      activeView,
      isLandscape,
      isFiltered: filters.hasResultFilters || bookings.length > 0,
      emptyHidden: filters.hidesByDefault ? { title: "No active venue bookings", onShowAll: filters.showAll } : undefined,
      isInitialLoading,
      error,
    },
  }
}
