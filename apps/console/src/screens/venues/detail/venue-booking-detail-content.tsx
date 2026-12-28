import { ReturnLink } from "@/components/routing/return-link"
import { ItemDiscussionPanel } from "@/features/item-discussion/item-discussion-panel"
import { useDetailReturn } from "@/hooks/use-detail-return"
import { RequestLinkField } from "@/features/request-links/request-link-field"
import { Prohibit as Prohibition, DotsThreeVertical as MoreVert, ArrowCounterClockwise as Undo, X as Xmark } from '@moc/ui/icons'
import { VenueBookingDecisionButtons } from "@/features/venues/venue-booking-decision-buttons"
import { VenueBookingMetaFields } from "@/features/venues/venue-booking-meta-fields"
import { VenueBookingCancellationAudit } from "@/features/venues/venue-booking-cancellation-audit"
import { VenueBookingCancelModal } from "@/features/venues/venue-booking-cancel-modal"
import { VenueBookingRejectModal } from "@/features/venues/venue-booking-reject-modal"
import { useVenueBookingCancel } from "@/features/venues/use-venue-booking-cancel"
import { useVenueBookingDecision } from "@/features/venues/use-venue-booking-decision"
import { useVenueBookingStatusFlags } from "@/features/venues/use-venue-booking-permissions"
import { useVenueBookings } from "@/features/venues/venue-bookings-provider"
import { TopBarActions } from "@/features/topbar"
import { routes } from "@/screens/console-routes"
import { Button } from "@moc/ui/components/controls/button"
import { Header } from "@moc/ui/components/display/header"
import { Page } from "@moc/ui/components/layout/page"
import { DetailPage } from "@moc/ui/components/layout/detail-page"
import { Dropdown } from "@moc/ui/components/overlays/dropdown"
import type { VenueBooking } from "@moc/types/venues"

type VenueBookingDetailContentProps = {
  booking: VenueBooking
}

export function VenueBookingDetailContent({ booking }: VenueBookingDetailContentProps) {
  const back = useDetailReturn(`/${routes.venues}`, "Back to venue bookings")
  const { state: { at } } = useVenueBookings()
  const cancel = useVenueBookingCancel(booking.id)
  const decision = useVenueBookingDecision(booking.id)
  const isCancelled = booking.status === "cancelled"
  const { canApprove, canReject, canRestore, canCancel, canManageBooking } = useVenueBookingStatusFlags(booking)

  function handleOpenCancel() {
    cancel.actions.openCancelModal(booking)
  }

  function handleRestore() {
    void cancel.actions.restoreBooking(booking)
  }

  function handleCancelConfirm(reason: string) {
    void cancel.actions.confirmCancel(reason)
  }

  function handleApprove() {
    void decision.actions.approveBooking(booking)
  }

  function handleOpenReject() {
    decision.actions.openRejectModal(booking)
  }

  function handleRejectOpenChange(open: boolean) {
    if (!open) decision.actions.closeRejectModal()
  }

  function handleRejectConfirm() {
    void decision.actions.confirmReject()
  }

  return (
    <DetailPage>
      <DetailPage.Back render={<ReturnLink to={back.href} />}>{back.label}</DetailPage.Back>

      <TopBarActions>
        {canApprove && <VenueBookingDecisionButtons onApprove={handleApprove} onReject={handleOpenReject} disabled={decision.state.isSubmitting} />}
        {canManageBooking && <Dropdown placement="bottom">
          <Dropdown.Trigger><Button.Icon aria-label="More booking actions" variant="secondary" icon={<MoreVert />} /></Dropdown.Trigger>
          <Dropdown.Panel>
            {canRestore ? (
              <Dropdown.Item onSelect={handleRestore}><Undo className="size-4" />Restore booking</Dropdown.Item>
            ) : (
              <>
                {canReject && !canApprove && <Dropdown.Item onSelect={handleOpenReject}><Xmark className="size-4 text-error" /><span className="text-error">Reject booking</span></Dropdown.Item>}
                {canCancel && <Dropdown.Item onSelect={handleOpenCancel}><Prohibition className="size-4 text-error" /><span className="text-error">Cancel booking</span></Dropdown.Item>}
              </>
            )}
          </Dropdown.Panel>
        </Dropdown>}
      </TopBarActions>

      <DetailPage.Header><Header.Lead className="min-w-0 gap-2"><Page.Title className="min-w-0 whitespace-normal [overflow-wrap:anywhere]">{booking.title}</Page.Title></Header.Lead></DetailPage.Header>
      <DetailPage.Section>
        <div className="flex flex-col gap-4">
          <VenueBookingMetaFields booking={booking} at={at} />
          <RequestLinkField kind="venue-booking" id={booking.id} />
        </div>
      </DetailPage.Section>
      {isCancelled && <><DetailPage.Divider /><DetailPage.Section><VenueBookingCancellationAudit booking={booking} /></DetailPage.Section></>}

      <DetailPage.Divider />
      <DetailPage.Section><ItemDiscussionPanel kind="venue-booking" itemId={booking.id} /></DetailPage.Section>

      <VenueBookingCancelModal
        open={cancel.state.cancelTarget !== null}
        onCancel={cancel.actions.closeCancelModal}
        onConfirm={handleCancelConfirm}
        isCancelling={cancel.state.isSubmitting}
        needsRefresh={cancel.state.needsRefresh}
        error={cancel.state.error}
      />
      <VenueBookingRejectModal
        open={decision.state.rejectTarget !== null}
        isRejecting={decision.state.isSubmitting}
        needsRefresh={decision.state.needsRefresh}
        error={decision.state.error}
        onOpenChange={handleRejectOpenChange}
        onConfirm={handleRejectConfirm}
      />
    </DetailPage>
  )
}
