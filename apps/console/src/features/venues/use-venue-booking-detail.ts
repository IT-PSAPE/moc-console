import { fetchVenueBookingById } from "@/data/fetch-venue-bookings"
import { useSharedWorkspaceDetail } from "@/hooks/use-workspace-detail"

export function useVenueBookingDetail(id: string | undefined) {
  const detail = useSharedWorkspaceDetail("venue-booking", { resource: "venue-bookings", fetcher: fetchVenueBookingById, id })

  return {
    state: { booking: detail.data, error: detail.error, isLoading: detail.isLoading },
    actions: { retry: detail.retry },
  }
}
