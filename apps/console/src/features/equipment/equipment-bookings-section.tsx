import { Badge } from "@moc/ui/components/display/badge";
import { DividedList } from "@moc/ui/components/display/divided-list";
import { ListItemCard } from "@moc/ui/components/display/list-item-card";
import { Section } from "@moc/ui/components/display/section";
import { RetryNotification } from "@moc/ui/components/feedback/retry-notification";
import { Skeleton } from "@moc/ui/components/feedback/skeleton";
import type { Booking } from "@moc/types/equipment";
import { EquipmentBookingRow } from "./equipment-booking-row";
import { useEquipmentBookings } from "./use-equipment-bookings";

export function EquipmentBookingsSection({ equipmentId }: { equipmentId: string }) {
  const { state, actions } = useEquipmentBookings(equipmentId);

  function renderBooking(booking: Booking) {
    return <EquipmentBookingRow key={booking.id} booking={booking} />;
  }

  return (
    <section className="space-y-3" aria-busy={state.isLoading || undefined}>
      <Section.Header size="sm" headingLevel="h2" title="Bookings" className="pb-0" />
      {state.error && state.bookings.length === 0 ? <RetryNotification title="Couldn't load bookings" description={state.error.message} onRetry={actions.retry} /> : null}
      {state.isLoading && <span role="status" className="sr-only">Loading bookings</span>}
      {state.isLoading || state.bookings.length > 0 ? (
        <DividedList>
          {state.isLoading ? (
            <ListItemCard.Root aria-hidden="true" className="landscape:min-h-20">
              <ListItemCard.Content className="gap-1.5">
                <Skeleton className="h-3 w-48 max-w-full" />
                <ListItemCard.Meta>
                  <Skeleton className="h-2.5 w-24" />
                  <Skeleton className="h-2.5 w-28" />
                  <Skeleton className="h-2.5 w-16" />
                </ListItemCard.Meta>
              </ListItemCard.Content>
            </ListItemCard.Root>
          ) : state.bookings.map(renderBooking)}
        </DividedList>
      ) : null}
      {!state.isLoading && !state.error && state.bookings.length === 0 ? <Badge color="green" label="Free" /> : null}
    </section>
  );
}
