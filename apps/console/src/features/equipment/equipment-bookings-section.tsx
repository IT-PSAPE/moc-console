import { Badge } from "@moc/ui/components/display/badge";
import { DividedList } from "@moc/ui/components/display/divided-list";
import { ListItemCard } from "@moc/ui/components/display/list-item-card";
import { Section } from "@moc/ui/components/display/section";
import { RetryNotification } from "@moc/ui/components/feedback/retry-notification";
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
      {state.error && state.bookings.length === 0 ? <RetryNotification title="Couldn't load bookings" description={state.error.message} onRetry={actions.retry} /> : null}
      {state.isLoading || state.bookings.length > 0 ? (
        <DividedList>
          {state.isLoading ? (
            <ListItemCard.Root role="status" className="landscape:min-h-20">
              <span className="sr-only">Loading bookings</span>
              <ListItemCard.Content aria-hidden="true" className="gap-1.5">
                <ListItemCard.Title className="h-3 w-36 max-w-full rounded bg-tertiary" />
                <ListItemCard.Subtitle className="h-3 w-48 max-w-full rounded bg-tertiary" />
              </ListItemCard.Content>
            </ListItemCard.Root>
          ) : state.bookings.map(renderBooking)}
        </DividedList>
      ) : null}
      {!state.isLoading && !state.error && state.bookings.length === 0 ? <Badge color="green" label="Free" /> : null}
    </section>
  );
}
