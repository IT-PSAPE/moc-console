import { Link } from "react-router-dom";
import { Badge } from "@moc/ui/components/display/badge";
import { InteractiveSurface } from "@moc/ui/components/controls/interactive-surface";
import { ListItemCard } from "@moc/ui/components/display/list-item-card";
import { bookingStatusColor, bookingStatusLabel, type Booking } from "@moc/types/equipment";
import { formatDateTimeRange } from "@moc/utils/date-format-range";
import { useDetailLinkState } from "@/hooks/use-detail-return";
import { routes } from "@/screens/console-routes";
import { useBookingAttention } from "./use-booking-attention";

export function EquipmentBookingRow({ booking }: { booking: Booking }) {
  const linkState = useDetailLinkState();
  const attention = useBookingAttention(booking);

  return (
    <InteractiveSurface.CardLink className="min-w-0" render={<Link to={`/${routes.bookings}/${booking.id}`} state={linkState} />} aria-label={booking.title}>
      <ListItemCard.Root>
        <ListItemCard.Content>
          <ListItemCard.Title>{booking.title}</ListItemCard.Title>
          <ListItemCard.Subtitle>{`${booking.bookedBy} · ${formatDateTimeRange(booking.checkedOutDate, booking.expectedReturnAt)}`}</ListItemCard.Subtitle>
        </ListItemCard.Content>
        <ListItemCard.Trailing className="@max-[36rem]/row:basis-auto">
          {attention ? <Badge color="red" label={attention.label} /> : <Badge color={bookingStatusColor[booking.status]} label={bookingStatusLabel[booking.status]} />}
        </ListItemCard.Trailing>
      </ListItemCard.Root>
    </InteractiveSurface.CardLink>
  );
}
