import { GroupedList } from "@moc/ui/components/display/grouped-list";
import { Indicator } from "@moc/ui/components/display/indicator";
import { Label } from "@moc/ui/components/display/text";
import type { VenueBooking } from "@moc/types/venues";
import { deriveVenueBookingSeriesPhase, venueBookingPhaseGroups } from "@moc/types/venues";
import { VenueBookingListRow } from "./venue-booking-list-row";
import { useVenueBookings } from "./venue-bookings-provider";

export function VenueBookingListView({ onSelect, bookings }: { onSelect: (booking: VenueBooking) => void; bookings: VenueBooking[] }) {
    const { state: { at } } = useVenueBookings();

    function renderBooking(booking: VenueBooking) {
        return <VenueBookingListRow key={booking.id} booking={booking} onSelect={onSelect} />
    }

    return (
        <GroupedList>
            {venueBookingPhaseGroups.map((group) => {
                const items = bookings.filter((booking) => deriveVenueBookingSeriesPhase(booking.status, booking.occurrences, at, booking) === group.key);
                if (items.length === 0) return null;
                return (
                    <GroupedList.Group key={group.key}>
                        <GroupedList.Header>
                            <Indicator.Dot color={group.color} className='size-2' />
                            <Label.xs className='text-quaternary'>{group.label}</Label.xs>
                        </GroupedList.Header>
                        <GroupedList.Content>
                            {items.map(renderBooking)}
                        </GroupedList.Content>
                    </GroupedList.Group>
                );
            })}
        </GroupedList>
    )
}
