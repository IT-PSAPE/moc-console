import type { CalendarEvent } from "@moc/ui/components/display/calendar";
import type { CalendarView } from "@moc/sdk/users";
import type { Booking } from "@moc/types/equipment/booking";
import type { Request } from "@moc/types/requests";
import type { VenueBooking } from "@moc/types/venues";
import type { WorkAttention } from "./work-attention";

export type ScheduleData = {
  bookings: Booking[];
  requests: Request[];
  venueBookings: VenueBooking[];
};

export type ScheduleEventType = "request" | "equipment" | "venue";
export type ScheduleItemType = "all" | ScheduleEventType;
export type ScheduleView = CalendarView;
export const scheduleItemTypeOptions: { value: ScheduleItemType; label: string }[] = [
  { value: "all", label: "All work" },
  { value: "request", label: "Requests" },
  { value: "equipment", label: "Equipment" },
  { value: "venue", label: "Venue" },
];
export type ScheduleItemKind = "request" | "equipment-checkout" | "equipment-return" | "venue";
export type ScheduleFilterGroup = {
  name: "categories" | "venueEvents" | "venues";
  label: string;
  options: { value: string; label: string }[];
  selected: string[];
};

export type ScheduleEvent = {
  type: ScheduleEventType;
  kind: ScheduleItemKind;
  title: string;
  href: string;
  id: string;
  category?: string;
  venueId?: string;
  eventId?: string;
  /** Set when the work is overdue or a venue booking is awaiting approval. */
  attention?: WorkAttention;
  /** Lower-cased text the Work search matches beyond the label. */
  searchText?: string;
};

export const scheduleEventColors: Record<ScheduleEventType, NonNullable<CalendarEvent["color"]>> = {
  request: "blue",
  equipment: "orange",
  venue: "purple",
};
