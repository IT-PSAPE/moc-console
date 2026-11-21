import { ItemDiscussionPanel } from "@/features/item-discussion/item-discussion-panel"
import { useDetailReturn } from "@/hooks/use-detail-return"
import { RequestLinkField } from "@/features/request-links/request-link-field"
import { Prohibit as Prohibition, Check, DotsThreeVertical as MoreVert, ArrowCounterClockwise as Undo, X as Xmark } from '@phosphor-icons/react'
import { Link } from "react-router-dom"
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
      <DetailPage.Back render={<Link to={back.href} />}>{back.label}</DetailPage.Back>

      <TopBarActions>
        {canManageBooking && <Dropdown placement="bottom">
          <Dropdown.Trigger><Button.Icon aria-label="More booking actions" variant="secondary" icon={<MoreVert weight="regular" />} /></Dropdown.Trigger>
          <Dropdown.Panel>
            {canRestore ? (
              <Dropdown.Item onSelect={handleRestore}><Undo className="size-4" />Restore booking</Dropdown.Item>
            ) : (
              <>
                {canApprove && <Dropdown.Item onSelect={handleApprove}><Check weight="regular" className="size-4 text-success" /><span className="text-success">Approve booking</span></Dropdown.Item>}
                {canReject && <Dropdown.Item onSelect={handleOpenReject}><Xmark weight="regular" className="size-4 text-error" /><span className="text-error">Reject booking</span></Dropdown.Item>}
                {canCancel && <Dropdown.Item onSelect={handleOpenCancel}><Prohibition className="size-4 text-error" /><span className="text-error">Cancel booking</span></Dropdown.Item>}
              </>
            )}
          </Dropdown.Panel>
        </Dropdown>}
      </TopBarActions>

      <DetailPage.Header><Header.Lead className="gap-2"><Page.Title>{booking.title}</Page.Title></Header.Lead></DetailPage.Header>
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
