export type CalendarEventLike = { date: Date; endDate?: Date; allDay?: boolean };
type CalendarDateRange = { start: string; end: string };

function startOfDay(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}

function addDays(date: Date, days: number): Date {
  const result = new Date(date);
  result.setDate(result.getDate() + days);
  return result;
}

function parseCalendarDate(value: string): Date {
  const date = new Date(`${value}T00:00:00`);
  const [year, month, day] = value.split('-').map(Number);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || date.getFullYear() !== year || date.getMonth() !== month - 1 || date.getDate() !== day) {
    return new Date(Number.NaN);
  }
  return date;
}

/** Match the browser-local calendar days shown by date-only filter controls. */
export function isWithinCalendarDateRange(value: string | null | undefined, range: CalendarDateRange): boolean {
  if (!range.start && !range.end) return true;
  const timestamp = value ? new Date(value).getTime() : Number.NaN;
  if (!Number.isFinite(timestamp)) return false;
  const start = range.start ? parseCalendarDate(range.start).getTime() : -Infinity;
  // Advance the calendar date so DST days can contain 23 or 25 hours.
  const end = range.end ? startOfDay(addDays(parseCalendarDate(range.end), 1)).getTime() : Infinity;
  return timestamp >= start && timestamp < end;
}

export function getCalendarDateRange(date: Date, days: number): Date[] {
  const firstDate = startOfDay(date);
  if (days === 7) firstDate.setDate(firstDate.getDate() - ((firstDate.getDay() + 6) % 7));
  return Array.from({ length: Math.max(0, days) }, (_, index) => addDays(firstDate, index));
}

export function getCalendarMonthDays(date: Date): Date[] {
  const firstOfMonth = new Date(date.getFullYear(), date.getMonth(), 1);
  const gridStart = addDays(firstOfMonth, -((firstOfMonth.getDay() + 6) % 7));
  const lastOfMonth = new Date(date.getFullYear(), date.getMonth() + 1, 0);
  const gridEnd = addDays(lastOfMonth, 6 - ((lastOfMonth.getDay() + 6) % 7));
  const count = (Date.UTC(gridEnd.getFullYear(), gridEnd.getMonth(), gridEnd.getDate()) - Date.UTC(gridStart.getFullYear(), gridStart.getMonth(), gridStart.getDate())) / 86400000 + 1;
  return getCalendarDateRange(gridStart, count);
}

export function getCalendarDateKey(date: Date): string {
  return `${date.getFullYear()}-${date.getMonth()}-${date.getDate()}`;
}

export function getCalendarDayEvents<T extends CalendarEventLike>(events: T[], date: Date): T[] {
  const dayStart = startOfDay(date).getTime();
  const dayEnd = addDays(new Date(dayStart), 1).getTime();
  return events.filter((event) => {
    const start = event.date?.getTime();
    if (!Number.isFinite(start)) return false;
    const end = event.endDate?.getTime();
    const effectiveEnd = Number.isFinite(end) && end! > start ? end! : start;
    if (effectiveEnd === start) return start >= dayStart && start < dayEnd;
    return start < dayEnd && effectiveEnd > dayStart;
  });
}

export function groupCalendarEventsByDate<T extends CalendarEventLike>(events: T[]): Map<string, T[]> {
  const groups = new Map<string, T[]>();
  for (const event of events) {
    if (!Number.isFinite(event.date?.getTime())) continue;
    const key = getCalendarDateKey(event.date);
    const group = groups.get(key);
    if (group) group.push(event);
    else groups.set(key, [event]);
  }
  return groups;
}
