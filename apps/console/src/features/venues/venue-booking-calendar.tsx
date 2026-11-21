import { Calendar, type CalendarEvent } from "@moc/ui/components/display/calendar"
import { Drawer } from "@moc/ui/components/overlays/drawer"
import type { VenueBooking } from "@moc/types/venues";
import { VenueBookingDrawer } from "./venue-booking-drawer";
import { ResponsiveDrawerTrigger } from "@/features/responsive-drawer-trigger";
import { routes } from "@/screens/console-routes";

export function VenueBookingCalendarView({ events }: { events: CalendarEvent<VenueBooking>[] }) {
    function renderBooking(event: CalendarEvent<VenueBooking>) {
        const booking = event.data;
        if (!booking) return null;

        return (
            <Drawer key={event.id}>
                <ResponsiveDrawerTrigger mobileHref={`/${routes.venues}/${booking.id}`} focusKey={event.id} className="w-full rounded-md text-left">
                    <Calendar.Event color={event.color}>{event.label}</Calendar.Event>
                </ResponsiveDrawerTrigger>
                <VenueBookingDrawer booking={booking} />
            </Drawer>
        );
    }

    return (
        <div>
            <Calendar events={events} renderEvent={renderBooking} />
        </div>
    )
}
