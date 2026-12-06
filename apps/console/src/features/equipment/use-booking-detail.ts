import { fetchBookingById } from "@/data/fetch-equipment";
import { useSharedWorkspaceDetail } from "@/hooks/use-workspace-detail";

export function useBookingDetail(id: string | undefined) {
  const detail = useSharedWorkspaceDetail("booking", { resource: "bookings", fetcher: fetchBookingById, id });

  return {
    state: { booking: detail.data, error: detail.error, isLoading: detail.isLoading },
    actions: { retry: detail.retry },
  };
}
