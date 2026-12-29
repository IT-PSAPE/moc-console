import { Button } from "@moc/ui/components/controls/button";
import { Dropdown } from "@moc/ui/components/overlays/dropdown";
import { ArrowCounterClockwise as Undo, DotsThreeVertical as MoreVert, Prohibit as Prohibition, X as Xmark } from "@moc/ui/icons";
import type { VenueBookingActions } from "./use-venue-booking-actions";

type VenueBookingMoreMenuProps = {
  booking: VenueBookingActions;
  size?: "sm" | "md";
};

export function VenueBookingMoreMenu({ booking: { actions, meta }, size }: VenueBookingMoreMenuProps) {
  if (!meta.canManageBooking) return null;

  return (
    <Dropdown placement="bottom">
      <Dropdown.Trigger>
        <Button.Icon aria-label="More booking actions" variant="secondary" size={size} icon={<MoreVert />} />
      </Dropdown.Trigger>
      <Dropdown.Panel>
        {meta.canRestore ? (
          <Dropdown.Item onSelect={actions.restore}><Undo className="size-4" />Restore booking</Dropdown.Item>
        ) : (
          <>
            {meta.canReject && !meta.canApprove && <Dropdown.Item tone="danger" onSelect={actions.openReject}><Xmark className="size-4" />Reject booking</Dropdown.Item>}
            {meta.canCancel && <Dropdown.Item tone="danger" onSelect={actions.openCancel}><Prohibition className="size-4" />Cancel booking</Dropdown.Item>}
          </>
        )}
      </Dropdown.Panel>
    </Dropdown>
  );
}
