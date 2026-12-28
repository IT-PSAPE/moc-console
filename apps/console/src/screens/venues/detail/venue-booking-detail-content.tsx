import { ReturnLink } from "@/components/routing/return-link"
import { ItemDiscussionPanel } from "@/features/item-discussion/item-discussion-panel"
import { useDetailReturn } from "@/hooks/use-detail-return"
import { RequestLinkField } from "@/features/request-links/request-link-field"
import { VenueBookingDecisionButtons } from "@/features/venues/venue-booking-decision-buttons"
import { VenueBookingDialogs } from "@/features/venues/venue-booking-dialogs"
import { VenueBookingMoreMenu } from "@/features/venues/venue-booking-more-menu"
import { useVenueBookingActions } from "@/features/venues/use-venue-booking-actions"
import { VenueBookingMetaFields } from "@/features/venues/venue-booking-meta-fields"
import { VenueBookingCancellationAudit } from "@/features/venues/venue-booking-cancellation-audit"
import { useVenueBookings } from "@/features/venues/venue-bookings-provider"
import { TopBarActions } from "@/features/topbar"
import { routes } from "@/screens/console-routes"
import { Header } from "@moc/ui/components/display/header"
import { Page } from "@moc/ui/components/layout/page"
import { DetailPage } from "@moc/ui/components/layout/detail-page"
import type { VenueBooking } from "@moc/types/venues"

type VenueBookingDetailContentProps = {
  booking: VenueBooking
}

export function VenueBookingDetailContent({ booking }: VenueBookingDetailContentProps) {
  const back = useDetailReturn(`/${routes.venues}`, "Back to venue bookings")
  const { state: { at } } = useVenueBookings()
  const venueBooking = useVenueBookingActions(booking)

  return (
    <DetailPage>
      <DetailPage.Back render={<ReturnLink to={back.href} />}>{back.label}</DetailPage.Back>

      <TopBarActions>
        {venueBooking.meta.canApprove && <VenueBookingDecisionButtons onApprove={venueBooking.actions.approve} onReject={venueBooking.actions.openReject} disabled={venueBooking.state.decision.isSubmitting} />}
        <VenueBookingMoreMenu booking={venueBooking} />
      </TopBarActions>

      <DetailPage.Header><Header.Lead className="min-w-0 gap-2"><Page.Title className="min-w-0 whitespace-normal [overflow-wrap:anywhere]">{booking.title}</Page.Title></Header.Lead></DetailPage.Header>
      <DetailPage.Section>
        <div className="flex flex-col gap-4">
          <VenueBookingMetaFields booking={booking} at={at} />
          <RequestLinkField kind="venue-booking" id={booking.id} />
        </div>
      </DetailPage.Section>
      {venueBooking.meta.isCancelled && <><DetailPage.Divider /><DetailPage.Section><VenueBookingCancellationAudit booking={booking} /></DetailPage.Section></>}

      <DetailPage.Divider />
      <DetailPage.Section><ItemDiscussionPanel kind="venue-booking" itemId={booking.id} /></DetailPage.Section>

      <VenueBookingDialogs booking={venueBooking} />
    </DetailPage>
  )
}
