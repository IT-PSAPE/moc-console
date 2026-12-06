import { GroupedList } from "@moc/ui/components/display/grouped-list";
import { Indicator } from "@moc/ui/components/display/indicator";
import { Label } from "@moc/ui/components/display/text";
import type { Booking } from "@moc/types/equipment";
import { bookingStatusGroup } from "@moc/types/equipment";
import { BookingListRow } from "./booking-list-row";

export function BookingListView({ bookings, onSelect }: { bookings: Booking[]; onSelect: (booking: Booking) => void }) {
  function renderBooking(booking: Booking) {
    return <BookingListRow key={booking.id} booking={booking} onSelect={onSelect} />
  }

  return (
    <GroupedList>
      {bookingStatusGroup.map((group) => {
        const items = bookings.filter((b) => b.status === group.key);
        if (items.length === 0) return null;
        return (
          <GroupedList.Group key={group.key}>
            <GroupedList.Header>
              <Indicator.Dot color={group.color} className="size-2" />
              <Label.xs className="text-quaternary">{group.label}</Label.xs>
            </GroupedList.Header>
            <GroupedList.Content>
              {items.map(renderBooking)}
            </GroupedList.Content>
          </GroupedList.Group>
        );
      })}
    </GroupedList>
  );
}
