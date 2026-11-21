import { ItemDiscussionPanel } from "@/features/item-discussion/item-discussion-panel"
import { useDetailLinkState } from "@/hooks/use-detail-return"
import { RequestLinkField } from "@/features/request-links/request-link-field"
import { Prohibit as Prohibition, Check, DotsThreeVertical as MoreVert, ArrowsOut as Expand, ArrowCounterClockwise as Undo, X as Xmark } from '@phosphor-icons/react';
import { Link } from "react-router-dom";
import { Drawer, useDrawer } from "@moc/ui/components/overlays/drawer";
import { Dropdown } from "@moc/ui/components/overlays/dropdown";
import { Divider } from "@moc/ui/components/display/divider";
import { Button } from "@moc/ui/components/controls/button";
import { Label } from "@moc/ui/components/display/text";
import { SplitPanel } from "@moc/ui/components/layout/split-panel";
import type { VenueBooking } from "@moc/types/venues";
import { routes } from "@/screens/console-routes";
import { useDrawerClose } from "@/hooks/use-drawer-close";
import { VenueBookingMetaFields } from "./venue-booking-meta-fields";
import { VenueBookingCancellationAudit } from "./venue-booking-cancellation-audit";
import { VenueBookingCancelModal } from "./venue-booking-cancel-modal";
import { VenueBookingRejectModal } from "./venue-booking-reject-modal";
import { useVenueBookingCancel } from "./use-venue-booking-cancel";
import { useVenueBookingDecision } from "./use-venue-booking-decision";
import { useVenueBookingStatusFlags } from "./use-venue-booking-permissions";
import { useVenueBookings } from "./venue-bookings-provider";

export type VenueBookingDrawerProps = {
  booking: VenueBooking;
  onClose?: () => void;
};

export function VenueBookingDrawer({ booking, onClose }: VenueBookingDrawerProps) {
  const { state: drawerState } = useDrawer();
  const closeDrawer = useDrawerClose(onClose);

  return (
    <Drawer.Portal>
      <Drawer.Backdrop />
      <Drawer.Panel aria-label={booking.title} className="max-w-lg">
        <VenueBookingPanelContent booking={booking} open={drawerState.isOpen} onClose={closeDrawer} />
      </Drawer.Panel>
    </Drawer.Portal>
  );
}

type VenueBookingPanelContentProps = {
  booking: VenueBooking;
  onClose: () => void;
  open: boolean;
};

export function VenueBookingPanelContent({ booking, open, onClose }: VenueBookingPanelContentProps) {
  const linkState = useDetailLinkState()
  const { state: { at } } = useVenueBookings();
  const cancel = useVenueBookingCancel(open ? booking.id : "");
  const decision = useVenueBookingDecision(open ? booking.id : "");
  const isCancelled = booking.status === "cancelled";
  const { canApprove, canReject, canRestore, canCancel, canManageBooking } = useVenueBookingStatusFlags(booking);

  function handleOpenCancel() {
    cancel.actions.openCancelModal(booking);
  }

  function handleRestore() {
    void cancel.actions.restoreBooking(booking);
  }

  function handleCancelConfirm(reason: string) {
    void cancel.actions.confirmCancel(reason);
  }

  function handleApprove() {
    void decision.actions.approveBooking(booking);
  }

  function handleOpenReject() {
    decision.actions.openRejectModal(booking);
  }

  function handleRejectOpenChange(open: boolean) {
    if (!open) decision.actions.closeRejectModal();
  }

  function handleRejectConfirm() {
    void decision.actions.confirmReject();
  }

  return (
    <>
      <SplitPanel.Header className="flex items-center gap-1">
        <Button.Icon aria-label="Close booking" variant="ghost" size="sm" icon={<Xmark weight="regular" />} onClick={onClose} />
        <Button.IconLink aria-label="Open full page" variant="ghost" size="sm" icon={<Expand />} render={<Link state={linkState} to={`/${routes.venues}/${booking.id}`} />} />
        <div className="flex-1" />
        {canManageBooking && <Dropdown placement="bottom">
          <Dropdown.Trigger>
            <Button.Icon aria-label="More booking actions" variant="secondary" size="sm" icon={<MoreVert weight="regular" />} />
          </Dropdown.Trigger>
          <Dropdown.Panel>
            {canRestore ? (
              <Dropdown.Item onSelect={handleRestore}>
                <Undo className="size-4" />
                Restore booking
              </Dropdown.Item>
            ) : (
              <>
                {canApprove && (
                  <Dropdown.Item onSelect={handleApprove}>
                    <Check weight="regular" className="size-4 text-success" />
                    <span className="text-success">Approve booking</span>
                  </Dropdown.Item>
                )}
                {canReject && (
                  <Dropdown.Item onSelect={handleOpenReject}>
                    <Xmark weight="regular" className="size-4 text-error" />
                    <span className="text-error">Reject booking</span>
                  </Dropdown.Item>
                )}
                {canCancel && <Dropdown.Item onSelect={handleOpenCancel}>
                  <Prohibition className="size-4 text-error" />
                  <span className="text-error">Cancel booking</span>
                </Dropdown.Item>}
              </>
            )}
          </Dropdown.Panel>
        </Dropdown>}
      </SplitPanel.Header>

      <SplitPanel.Content>
        <Label.md className="[overflow-wrap:anywhere]">{booking.title}</Label.md>

        <VenueBookingMetaFields booking={booking} at={at} />

        <RequestLinkField kind="venue-booking" id={booking.id} />

        {isCancelled && (
          <>
            <Divider className="my-0" />
            <VenueBookingCancellationAudit booking={booking} />
          </>
        )}
        <Divider className="my-0" />
        <ItemDiscussionPanel kind="venue-booking" itemId={booking.id} enabled={open} />
      </SplitPanel.Content>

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
    </>
  );
}
