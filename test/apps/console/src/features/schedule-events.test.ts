import { describe, expect, test } from "vitest";
import { getAgendaEvents, getAgendaGroups, getScheduleEvents, matchesScheduleFilters } from "../../../../../apps/console/src/features/schedule/schedule-events";
import type { ScheduleData } from "../../../../../apps/console/src/features/schedule/schedule-types";

const baseData: ScheduleData = {
  requests: [
    { id: "late", title: "Late request", dueDate: "2020-01-01", status: "in_progress", category: "crew" } as ScheduleData["requests"][number],
    { id: "done", title: "Done request", dueDate: "2020-01-01", status: "completed", category: "crew" } as ScheduleData["requests"][number],
    { id: "future", title: "Future request", dueDate: "2030-01-01", status: "not_started", category: "crew" } as ScheduleData["requests"][number],
    { id: "archived", title: "Archived request", dueDate: "2030-01-01", status: "archived", category: "crew" } as ScheduleData["requests"][number],
  ],
  bookings: [
    { id: "open", title: "Outstanding", checkedOutDate: "2020-01-01", expectedReturnAt: "2020-01-02", returnedDate: null, status: "checked_out", items: [] } as ScheduleData["bookings"][number],
    { id: "archived-booking", title: "Archived booking", checkedOutDate: "2030-01-01", expectedReturnAt: "2030-01-02", returnedDate: null, status: "archived", items: [] } as ScheduleData["bookings"][number],
    { id: "returned", title: "Returned", checkedOutDate: "2020-01-01", expectedReturnAt: "2020-01-02", returnedDate: "2020-01-03", status: "returned", items: [] } as ScheduleData["bookings"][number],
  ],
  venueBookings: [
    { id: "past-venue", title: "Past venue", venueId: "room-a", eventId: "event-a", status: "approved", occurrences: [{ index: 0, startsAt: "2020-01-01T10:00:00.000Z", endsAt: "2020-01-01T11:00:00.000Z" }] } as ScheduleData["venueBookings"][number],
    { id: "cancelled", title: "Cancelled", venueId: "room-a", eventId: "event-a", status: "cancelled", occurrences: [{ index: 0, startsAt: "2030-01-01T10:00:00.000Z", endsAt: "2030-01-01T11:00:00.000Z" }] } as ScheduleData["venueBookings"][number],
    { id: "rejected", title: "Rejected", venueId: "room-a", eventId: "event-a", status: "rejected", occurrences: [{ index: 0, startsAt: "2030-01-01T10:00:00.000Z", endsAt: "2030-01-01T11:00:00.000Z" }] } as ScheduleData["venueBookings"][number],
    { id: "future-venue", title: "Future venue", venueId: "room-a", eventId: "event-a", status: "approved", occurrences: [{ index: 0, startsAt: "2030-01-01T10:00:00.000Z", endsAt: "2030-01-01T11:00:00.000Z" }] } as ScheduleData["venueBookings"][number],
  ],
};

describe("Work agenda events", () => {
  test("groups items by local calendar day in chronological order", () => {
    const groups = getAgendaGroups([
      { date: new Date(2026, 9, 16, 9), label: "Tomorrow" },
      { date: new Date(2026, 9, 15, 23), label: "Late today" },
      { date: new Date(2026, 9, 15, 1), label: "Early today" },
    ]);
    expect(groups.map(group => group.date.getDate())).toEqual([15, 16]);
    expect(groups[0].events.map(event => event.label)).toEqual(["Late today", "Early today"]);
    expect(groups[1].events.map(event => event.label)).toEqual(["Tomorrow"]);
  });
  test("keeps future work, overdue unfinished requests and unreturned equipment", () => {
    const events = getScheduleEvents(baseData, "UTC");
    const agenda = getAgendaEvents(events, new Date("2025-01-01T12:00:00.000Z"));
    expect(agenda.map(event => event.data?.id)).toEqual(expect.arrayContaining(["future", "future-venue:0", "open"]));
    expect(agenda.some(event => event.data?.id === "late" && event.data.kind === "request")).toBe(true);
    expect(agenda.some(event => event.data?.id === "open" && event.data.kind === "equipment-checkout")).toBe(false);
  });

  test("excludes completed, archived, returned, cancelled and rejected work from overdue agenda items", () => {
    const agenda = getAgendaEvents(getScheduleEvents(baseData, "UTC"), new Date("2025-01-01T12:00:00.000Z"));
    expect(agenda.some(event => event.data?.id === "done")).toBe(false);
    expect(agenda.some(event => event.data?.id === "archived")).toBe(false);
    expect(agenda.some(event => event.data?.id === "returned")).toBe(false);
    expect(agenda.some(event => event.data?.id === "past-venue:0")).toBe(false);
    expect(agenda.some(event => event.data?.id === "cancelled:0")).toBe(false);
    expect(agenda.some(event => event.data?.id === "rejected:0")).toBe(false);
    expect(agenda.some(event => event.data?.id === "archived-booking")).toBe(false);
  });

  test("creates distinct equipment collection and return events", () => {
    const events = getScheduleEvents(baseData, "UTC").filter(event => event.data?.id === "open");
    expect(events.map(event => event.data?.kind)).toEqual(["equipment-checkout", "equipment-return"]);
    expect(events.every(event => event.allDay)).toBe(true);
    const returned = getScheduleEvents(baseData, "UTC").find(event => event.data?.id === "returned" && event.data.kind === "equipment-return");
    expect(returned?.date.toISOString()).toBe("2020-01-03T00:00:00.000Z");
  });

  test("applies OR within each selected dimension and AND across dimensions", () => {
    const events = getScheduleEvents(baseData, "UTC");
    const futureRequest = events.find(event => event.data?.id === "future");
    const futureVenue = events.find(event => event.data?.id === "future-venue:0");
    expect(matchesScheduleFilters(futureRequest!, { types: ["request", "venue"], categories: ["crew", "stage"], venueEvents: [], venues: [] })).toBe(true);
    expect(matchesScheduleFilters(futureVenue!, { types: ["venue"], categories: ["crew"], venueEvents: [], venues: [] })).toBe(true);
    expect(matchesScheduleFilters(futureVenue!, { types: ["request", "venue"], categories: [], venueEvents: ["event-a", "event-b"], venues: ["room-a"] })).toBe(true);
    expect(matchesScheduleFilters(futureVenue!, { types: ["venue"], categories: [], venueEvents: ["event-a"], venues: ["room-b"] })).toBe(false);
    expect(matchesScheduleFilters(futureRequest!, { types: ["request"], categories: ["stage"], venueEvents: [], venues: [] })).toBe(false);
    expect(matchesScheduleFilters(futureVenue!, { types: ["request"], categories: [], venueEvents: ["event-a"], venues: [] })).toBe(false);
    expect(matchesScheduleFilters(futureRequest!, { types: ["request", "venue"], categories: ["crew"], venueEvents: ["event-a"], venues: ["room-a"] })).toBe(true);
  });

  test("searches work labels without case or surrounding whitespace and combines with the selected type", () => {
    const events = getScheduleEvents(baseData, "UTC");
    const filters = { types: [], categories: [], venueEvents: [], venues: [], search: "  FUTURE  " };
    expect(events.filter(event => matchesScheduleFilters(event, filters)).map(event => event.data?.id)).toEqual(["future", "future-venue:0"]);
    expect(events.filter(event => matchesScheduleFilters(event, { ...filters, types: ["venue"] })).map(event => event.data?.id)).toEqual(["future-venue:0"]);
    expect(events.filter(event => matchesScheduleFilters(event, { ...filters, search: "nothing matches" }))).toEqual([]);
    expect(events.filter(event => matchesScheduleFilters(event, { ...filters, search: "  " }))).toHaveLength(events.length);
  });

  test("marks overdue and awaiting-approval work with attention and an error tone only when overdue", () => {
    const now = new Date("2026-10-16T12:00:00.000Z");
    const data: ScheduleData = {
      requests: [{ ...baseData.requests[0], id: "late", dueDate: "2026-10-15" }, { ...baseData.requests[0], id: "due-today", dueDate: "2026-10-16" }],
      bookings: [
        { ...baseData.bookings[0], id: "unreturned", status: "checked_out", checkedOutDate: "2026-10-14T09:00:00.000Z", expectedReturnAt: "2026-10-16T07:00:00.000Z" },
        { ...baseData.bookings[0], id: "uncollected", status: "booked", checkedOutDate: "2026-10-16T08:00:00.000Z", expectedReturnAt: "2026-10-17T08:00:00.000Z" },
      ],
      venueBookings: [{ ...baseData.venueBookings[3], id: "pending", status: "auto", startsAt: "2026-10-18T09:00:00.000Z", occurrences: [{ index: 0, startsAt: "2026-10-18T09:00:00.000Z", endsAt: "2026-10-18T10:00:00.000Z" }] }],
    };
    const events = getScheduleEvents(data, "UTC", now);
    const find = (id: string, kind: string) => events.find(event => event.data?.id === id && event.data.kind === kind);
    expect(find("late", "request")).toMatchObject({ color: "red", overdue: true, data: { attention: { label: "Overdue" } } });
    expect(find("due-today", "request")?.data?.attention).toBeUndefined();
    expect(find("unreturned", "equipment-return")).toMatchObject({ color: "red", overdue: true, data: { attention: { label: "Not returned" } } });
    expect(find("unreturned", "equipment-checkout")?.data?.attention).toBeUndefined();
    expect(find("uncollected", "equipment-checkout")).toMatchObject({ color: "red", overdue: true, data: { attention: { label: "Not collected" } } });
    expect(find("pending:0", "venue")).toMatchObject({ color: "purple", data: { attention: { label: "Needs approval", overdue: false } } });
    expect(find("pending:0", "venue")?.overdue).toBeUndefined();
  });

  test("searches requester, equipment names, venue and tracking code beyond the label", () => {
    const data: ScheduleData = {
      requests: [{ ...baseData.requests[2], id: "sound", title: "Chapel", requestedBy: "Thandi Mokoena" }],
      bookings: [{ ...baseData.bookings[0], id: "kit", title: "Weekend kit", bookedBy: "Sipho", trackingCode: "EQ-77", status: "booked", items: [{ id: "item", equipmentId: "cam", equipmentName: "Sony FX3" }] } as ScheduleData["bookings"][number]],
      venueBookings: [{ ...baseData.venueBookings[3], id: "hall", title: "Rehearsal", venueName: "Main Hall", requestedBy: "Lerato", trackingCode: "VN-12" }],
    };
    const events = getScheduleEvents(data, "UTC");
    const search = (value: string) => events.filter(event => matchesScheduleFilters(event, { types: [], categories: [], venueEvents: [], venues: [], search: value })).map(event => event.data?.id);
    expect(search("thandi")).toEqual(["sound"]);
    expect(search("sony fx3")).toEqual(["kit", "kit"]);
    expect(search("eq-77")).toEqual(["kit", "kit"]);
    expect(search("main hall")).toEqual(["hall:0"]);
    expect(search("lerato")).toEqual(["hall:0"]);
  });

  test("keeps date-only request dates on the selected browser timezone day", () => {
    const request = { ...baseData.requests[0], id: "timezone", dueDate: "2026-10-16" };
    const events = getScheduleEvents({ ...baseData, requests: [request] }, "America/Los_Angeles");
    const event = events.find(item => item.data?.id === "timezone");
    expect(event).toBeDefined();
    expect(new Intl.DateTimeFormat("en-CA", { timeZone: "America/Los_Angeles", year: "numeric", month: "2-digit", day: "2-digit" }).format(event!.date)).toBe("2026-10-16");
    expect(event?.allDay).toBe(true);
  });

  test("preserves venue occurrence end times for calendar overlap and timed labels", () => {
    const event = getScheduleEvents(baseData, "UTC").find(item => item.data?.id === "future-venue:0");
    expect(event?.date.toISOString()).toBe("2030-01-01T10:00:00.000Z");
    expect(event?.endDate?.toISOString()).toBe("2030-01-01T11:00:00.000Z");
    expect(event?.allDay).toBe(false);
  });

  test("includes legacy venue windows and only matches Other when the booking names a custom event", () => {
    const legacy = { ...baseData.venueBookings[3], startsAt: "2030-01-01T10:00:00.000Z", endsAt: "2030-01-01T11:00:00.000Z", eventId: null, eventOther: null, occurrences: [] };
    const events = getScheduleEvents({ requests: [], bookings: [], venueBookings: [legacy, { ...legacy, id: "custom", eventOther: "Rehearsal" }] }, "UTC");
    expect(events.map(event => event.data?.id)).toEqual(["future-venue:0", "custom:0"]);
    const filtered = events.filter(event => matchesScheduleFilters(event, { types: ["venue"], categories: [], venueEvents: ["other"], venues: [] }));
    expect(filtered.map(event => event.data?.id)).toEqual(["custom:0"]);
  });
});


test("keeps overnight venue events until their final local calendar day without treating them as overdue", () => {
  const today = new Date(2026, 10, 18, 12);
  const events = getScheduleEvents({ requests: [], bookings: [], venueBookings: [{ ...baseData.venueBookings[0], id: "multi-day", occurrences: [{ index: 0, startsAt: "2026-11-17T22:00:00Z", endsAt: "2026-11-19T01:00:00Z" }] }] }, "UTC");
  expect(getAgendaEvents(events, today)).toEqual(events);
  expect(getAgendaGroups(events, today)[0].date).toEqual(new Date(2026, 10, 18));
  expect(getAgendaEvents(events, new Date(2026, 10, 19, 23))).toEqual(events);
  expect(getAgendaEvents(events, new Date(2026, 10, 20))).toEqual([]);
  const midnightEnd = [{ ...events[0], endDate: new Date(2026, 10, 18) }];
  expect(getAgendaEvents(midnightEnd, today)).toEqual([]);
});
