import type { CalendarEvent } from "@moc/ui/components/display/calendar";
import type { Booking } from "@moc/types/equipment/booking";
import type { Request } from "@moc/types/requests";
import type { VenueBooking } from "@moc/types/venues";
import { routes } from "@/screens/console-routes";
import { getBrowserTimeZone } from "@moc/utils/browser-date-time";
import { formatTime } from "@moc/utils/date-format";
import { formatTimeRange } from "@moc/utils/date-format-range";
import { parseDateTimeInputToUtcIso } from "@moc/utils/zoned-date-time";
import { getBookingAttention, getRequestAttention, getVenueApprovalAttention, type WorkAttention } from "./work-attention";
import type { ScheduleData } from "./schedule-types";
import { scheduleEventColors, type ScheduleEvent, type ScheduleEventType } from "./schedule-types";

function parseScheduleDate(date: string | Date, timezone: string): Date {
  if (date instanceof Date) return date;
  try {
    if (/^\d{4}-\d{2}-\d{2}$/.test(date)) return new Date(parseDateTimeInputToUtcIso(`${date}T00:00`, timezone));
    return new Date(date);
  } catch {
    return new Date(Number.NaN);
  }
}

function createEvent(type: ScheduleEventType, kind: ScheduleEvent["kind"], id: string, title: string, date: string | Date, href: string, timezone: string, label: string, extra: Partial<ScheduleEvent> = {}, timing: { endDate?: string | Date; allDay?: boolean } = {}): CalendarEvent<ScheduleEvent> | null {
  const eventDate = parseScheduleDate(date, timezone);
  if (Number.isNaN(eventDate.getTime())) return null;
  const endDate = timing.endDate === undefined ? undefined : parseScheduleDate(timing.endDate, timezone);
  const data: ScheduleEvent = { type, kind, title, id, href, ...extra };
  const overdue = data.attention?.overdue === true;
  return { id: `${kind}:${id}:${eventDate.toISOString()}`, date: eventDate, label: `${label} · ${title}`, color: overdue ? "red" : scheduleEventColors[type], ...(overdue ? { overdue } : {}), data, allDay: timing.allDay ?? (typeof date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(date)), ...(endDate && !Number.isNaN(endDate.getTime()) ? { endDate } : {}) };
}

function isBeforeToday(date: Date, today: Date): boolean {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime() < new Date(today.getFullYear(), today.getMonth(), today.getDate()).getTime();
}

function toSearchText(...values: (string | null | undefined)[]): string {
  return values.filter(Boolean).join(" ").toLocaleLowerCase();
}

function addRequest(events: CalendarEvent<ScheduleEvent>[], request: Request, timezone: string, now: Date) {
  if (request.status === "archived") return;
  const attention = getRequestAttention(request, now, timezone) ?? undefined;
  const searchText = toSearchText(request.requestedBy, request.who, request.what, request.categoryName, request.category);
  const event = createEvent("request", "request", request.id, request.title, request.dueDate, `/${routes.requests}/${request.id}`, timezone, "Request", { category: request.category, attention, searchText }, { allDay: typeof request.dueDate === "string" && /^\d{4}-\d{2}-\d{2}$/.test(request.dueDate) });
  if (event) events.push(event);
}

function addEquipment(events: CalendarEvent<ScheduleEvent>[], booking: Booking, timezone: string, now: Date) {
  if (booking.status === "archived") return;
  const href = `/${routes.bookings}/${booking.id}`;
  const attention = getBookingAttention(booking, now) ?? undefined;
  const searchText = toSearchText(booking.bookedBy, booking.trackingCode, ...booking.items.map((item) => item.equipmentName), ...(booking.requestedEquipment ?? []));
  const checkout = createEvent("equipment", "equipment-checkout", booking.id, booking.title, booking.checkedOutDate, href, timezone, "Equipment collection", { searchText, attention: attention?.kind === "equipment-not-collected" ? attention : undefined });
  const returnedDate = booking.returnedDate ?? booking.expectedReturnAt;
  const returnEvent = createEvent("equipment", "equipment-return", booking.id, booking.title, returnedDate, href, timezone, "Equipment return", { searchText, attention: attention?.kind === "equipment-not-returned" ? attention : undefined });
  if (checkout) events.push(checkout);
  if (returnEvent) events.push(returnEvent);
}

function addVenue(events: CalendarEvent<ScheduleEvent>[], booking: VenueBooking, timezone: string, now: Date) {
  if (booking.status === "cancelled" || booking.status === "rejected") return;
  const approval = getVenueApprovalAttention(booking, now) ?? undefined;
  const searchText = toSearchText(booking.requestedBy, booking.venueName, booking.eventName, booking.eventOther, booking.trackingCode);
  const occurrences = booking.occurrences.length ? booking.occurrences : [{ index: 0, startsAt: booking.startsAt, endsAt: booking.endsAt }];
  for (const occurrence of occurrences) {
    const attention: WorkAttention | undefined = approval && new Date(occurrence.startsAt).getTime() === approval.at.getTime() ? approval : undefined;
    const event = createEvent("venue", "venue", `${booking.id}:${occurrence.index}`, booking.title, occurrence.startsAt, `/${routes.venues}/${booking.id}`, timezone, "Venue booking", { venueId: booking.venueId, eventId: booking.eventId ?? (booking.eventOther ? "other" : undefined), attention, searchText }, { endDate: occurrence.endsAt });
    if (event) events.push(event);
  }
}

export function getScheduleEvents(data: Pick<ScheduleData, "requests" | "bookings" | "venueBookings">, timezone = getBrowserTimeZone(), now = new Date()): CalendarEvent<ScheduleEvent>[] {
  const events: CalendarEvent<ScheduleEvent>[] = [];
  data.requests.forEach((request) => addRequest(events, request, timezone, now));
  data.bookings.forEach((booking) => addEquipment(events, booking, timezone, now));
  data.venueBookings.forEach((booking) => addVenue(events, booking, timezone, now));
  return events.sort((left, right) => left.date.getTime() - right.date.getTime());
}

export function getAgendaEvents(events: CalendarEvent<ScheduleEvent>[], today = new Date()): CalendarEvent<ScheduleEvent>[] {
  return events.filter((event) => {
    const data = event.data;
    if (!data) return false;
    if (!isBeforeToday(event.date, today)) return true;
    const todayStart = new Date(today.getFullYear(), today.getMonth(), today.getDate());
    if (event.endDate && event.endDate > todayStart) return true;
    return data.attention?.overdue === true;
  });
}


export function getAgendaGroups(events: CalendarEvent<ScheduleEvent>[], today?: Date): { date: Date; events: CalendarEvent<ScheduleEvent>[] }[] {
  const todayStart = today ? new Date(today.getFullYear(), today.getMonth(), today.getDate()) : null;
  const groups = new Map<number, { date: Date; events: CalendarEvent<ScheduleEvent>[] }>();
  for (const event of events) {
    if (!Number.isFinite(event.date.getTime())) continue;
    const date = todayStart && event.date < todayStart && event.endDate && event.endDate > todayStart ? todayStart : new Date(event.date.getFullYear(), event.date.getMonth(), event.date.getDate());
    const key = date.getTime();
    const group = groups.get(key);
    if (group) group.events.push(event);
    else groups.set(key, { date, events: [event] });
  }
  return [...groups.values()].sort((left, right) => left.date.getTime() - right.date.getTime());
}

export type ScheduleFilters = { types: ScheduleEventType[]; categories: string[]; venueEvents: string[]; venues: string[]; search?: string };

export function matchesScheduleFilters(event: CalendarEvent<ScheduleEvent>, filters: ScheduleFilters): boolean {
  const item = event.data;
  if (!item) return false;
  const search = filters.search?.trim().toLocaleLowerCase();
  if (search && !event.label.toLocaleLowerCase().includes(search) && !item.searchText?.includes(search)) return false;
  if (filters.types.length && !filters.types.includes(item.type)) return false;
  if (item.type === "request" && filters.categories.length && !filters.categories.includes(item.category ?? "")) return false;
  if (item.type === "venue" && filters.venueEvents.length && !filters.venueEvents.includes(item.eventId ?? "")) return false;
  if (item.type === "venue" && filters.venues.length && !filters.venues.includes(item.venueId ?? "")) return false;
  return true;
}

export function getEventTime(event: CalendarEvent, includeEnd = false) {
  if (event.allDay) return undefined;
  return includeEnd ? formatTimeRange(event.date, event.endDate) : formatTime(event.date);
}

export function getVisibleEventTitle(event: ScheduleEvent) {
  if (event.kind === "equipment-checkout") return `Collection: ${event.title}`;
  if (event.kind === "equipment-return") return `Return: ${event.title}`;
  return event.title;
}
