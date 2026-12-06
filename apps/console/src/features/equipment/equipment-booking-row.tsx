import { Link } from "react-router-dom";
import { InteractiveSurface } from "@moc/ui/components/controls/interactive-surface";
import type { Booking } from "@moc/types/equipment";
import { useDetailLinkState } from "@/hooks/use-detail-return";
import { routes } from "@/screens/console-routes";
import { BookingItemContent } from "./booking-item-content";

export function EquipmentBookingRow({ booking }: { booking: Booking }) {
  const linkState = useDetailLinkState();

  return (
    <InteractiveSurface.CardLink className="min-w-0" render={<Link to={`/${routes.bookings}/${booking.id}`} state={linkState} />} aria-label={booking.title}>
      <BookingItemContent booking={booking} />
    </InteractiveSurface.CardLink>
  );
}
