import { useParams } from "react-router-dom"
import { useBookingDetail } from "@/features/equipment/use-booking-detail"
import { useBreadcrumbOverride } from "@moc/ui/components/navigation/breadcrumb"
import { EmptyState } from "@moc/ui/components/feedback/empty-state"
import { Page } from "@moc/ui/components/layout/page"
import { ListChecks as TaskList } from '@moc/ui/icons'
import { BookingDetailContent } from "./booking-detail-content"
import { ResourceLoadError } from "@/components/feedback/resource-load-error"
import { routes } from "@/screens/console-routes"
import { DetailLoading } from "@/components/feedback/detail-loading"

export function BookingDetailScreen() {
  const { id } = useParams<{ id: string }>()
  const { state, actions } = useBookingDetail(id)
  useBreadcrumbOverride(id ?? "", state.booking?.title)

  if (state.isLoading) return <DetailLoading fallbackHref={`/${routes.bookings}`} fallbackLabel="Back to bookings" />;

  if (state.error) {
    return <Page.Message><ResourceLoadError title="Couldn't load booking" error={state.error} onRetry={actions.retry} /></Page.Message>
  }

  if (!state.booking) {
    return (
      <Page.Message>
        <EmptyState headingLevel="h1" icon={<TaskList />} title="Booking not found" description="This booking may have been deleted, or the link is no longer valid." />
      </Page.Message>
    )
  }

  return <BookingDetailContent booking={state.booking} />
}
