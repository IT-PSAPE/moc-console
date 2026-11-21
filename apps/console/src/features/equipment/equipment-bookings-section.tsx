import { Badge } from "@moc/ui/components/display/badge";
import { DividedList } from "@moc/ui/components/display/divided-list";
import { Section } from "@moc/ui/components/display/section";
import { RetryNotification } from "@moc/ui/components/feedback/retry-notification";
import { LoadingSpinner } from "@moc/ui/components/feedback/spinner";
import type { Booking } from "@moc/types/equipment";
import { EquipmentBookingRow } from "./equipment-booking-row";
import { useEquipmentBookings } from "./use-equipment-bookings";

export function EquipmentBookingsSection({ equipmentId }: { equipmentId: string }) {
  const { state, actions } = useEquipmentBookings(equipmentId);

  function renderBooking(booking: Booking) {
    return <EquipmentBookingRow key={booking.id} booking={booking} />;
  }

  return (
    <section className="space-y-3">
      <Section.Header size="sm" headingLevel="h2" title="Bookings" className="pb-0" />
      {state.error && state.bookings.length === 0 ? <RetryNotification title="Bookings couldn't load" description={state.error.message} onRetry={actions.retry} /> : null}
      {state.isLoading && state.bookings.length === 0 ? <LoadingSpinner size="sm" className="h-control-sm justify-start px-3" /> : null}
      {state.bookings.length > 0 ? <DividedList>{state.bookings.map(renderBooking)}</DividedList> : null}
      {!state.isLoading && !state.error && state.bookings.length === 0 ? <Badge color="green" label="Free" /> : null}
    </section>
  );
}
