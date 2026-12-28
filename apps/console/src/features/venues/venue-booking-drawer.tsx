import { ItemDiscussionPanel } from "@/features/item-discussion/item-discussion-panel"
import { useDetailLinkState } from "@/hooks/use-detail-return"
import { RequestLinkField } from "@/features/request-links/request-link-field"
import { ArrowsOut as Expand, X as Xmark } from '@moc/ui/icons';
import { Link } from "react-router-dom";
import { Drawer, useDrawer } from "@moc/ui/components/overlays/drawer";
import { Divider } from "@moc/ui/components/display/divider";
import { Button } from "@moc/ui/components/controls/button";
import { Label } from "@moc/ui/components/display/text";
import { SplitPanel } from "@moc/ui/components/layout/split-panel";
import type { VenueBooking } from "@moc/types/venues";
import { routes } from "@/screens/console-routes";
import { useDrawerClose } from "@/hooks/use-drawer-close";
import { VenueBookingDialogs } from "./venue-booking-dialogs";
import { VenueBookingMoreMenu } from "./venue-booking-more-menu";
import { useVenueBookingActions } from "./use-venue-booking-actions";
import { VenueBookingMetaFields } from "./venue-booking-meta-fields";
import { VenueBookingDecisionButtons } from "./venue-booking-decision-buttons";
import { VenueBookingCancellationAudit } from "./venue-booking-cancellation-audit";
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
  const venueBooking = useVenueBookingActions(booking, open ? booking.id : "");

  return (
    <>
      <SplitPanel.Header>
        <Button.Icon aria-label="Close booking" variant="ghost" size="sm" icon={<Xmark />} onClick={onClose} />
        <Button.IconLink aria-label="Open full page" variant="ghost" size="sm" icon={<Expand />} render={<Link state={linkState} to={`/${routes.venues}/${booking.id}`} />} />
        <div className="flex-1" />
        {venueBooking.meta.canApprove && <VenueBookingDecisionButtons size="sm" onApprove={venueBooking.actions.approve} onReject={venueBooking.actions.openReject} disabled={venueBooking.state.decision.isSubmitting} />}
        <VenueBookingMoreMenu booking={venueBooking} size="sm" />
      </SplitPanel.Header>

      <SplitPanel.Content>
        <Label.md className="[overflow-wrap:anywhere]">{booking.title}</Label.md>

        <VenueBookingMetaFields booking={booking} at={at} />

        <RequestLinkField kind="venue-booking" id={booking.id} />

        {venueBooking.meta.isCancelled && (
          <>
            <Divider />
            <VenueBookingCancellationAudit booking={booking} />
          </>
        )}
        <Divider />
        <ItemDiscussionPanel kind="venue-booking" itemId={booking.id} enabled={open} />
      </SplitPanel.Content>

      <VenueBookingDialogs booking={venueBooking} />
    </>
  );
}
