import { getCalendarDateRange, type CalendarEventLike } from './calendar-date-range'
import { formatLongDate, formatMonthYear, formatShortDate, formatTime, getDateParts } from './date-format'

/** Week and day views draw one hour at this many pixels, so a full day is 24 times it. */
export const calendarHourHeight = 56

export function formatCalendarDate(date: Date): string { return formatLongDate(date) }
export function formatCalendarWeekday(date: Date): string { return getDateParts(date).weekday }
export function formatCalendarTime(date: Date): string { return formatTime(date) }
/** Hour gutter label such as `08:00`. */
export function formatCalendarHour(hour: number): string { return `${String(hour).padStart(2, '0')}:00` }

export function isCalendarEventPast(event: CalendarEventLike, now: Date): boolean {
    const start = event.date.getTime()
    if (!Number.isFinite(start)) return false
    const end = event.endDate?.getTime()
    if (Number.isFinite(end) && end! > start) return end! <= now.getTime()
    if (event.allDay) return new Date(event.date.getFullYear(), event.date.getMonth(), event.date.getDate() + 1).getTime() <= now.getTime()
    return start < now.getTime()
}

export function prioritizeCalendarEvents<T extends CalendarEventLike>(events: T[], now: Date): T[] {
    function compareEvents(left: T, right: T): number {
        const priority = Number(isCalendarEventPast(left, now)) - Number(isCalendarEventPast(right, now))
        return priority || left.date.getTime() - right.date.getTime()
    }
    return [...events].sort(compareEvents)
}

export function getCalendarCurrentTimeScrollTop(now: Date, viewportHeight: number, headerHeight: number, scrollHeight: number): number {
    const currentMinute = now.getHours() * 60 + now.getMinutes()
    const availableHeight = Math.max(0, viewportHeight - headerHeight)
    const target = currentMinute * calendarHourHeight / 60 - availableHeight / 3
    return Math.max(0, Math.min(target, scrollHeight - viewportHeight))
}

export function getCalendarToolbarLabels(date: Date, view: string): { title: string; range: string | undefined } {
    const week = getCalendarDateRange(date, 7)
    const monthStart = new Date(date.getFullYear(), date.getMonth(), 1)
    const monthEnd = new Date(date.getFullYear(), date.getMonth() + 1, 0)
    const title = view === 'day' ? formatCalendarDate(date) : formatMonthYear(date)
    const range = view === 'week' ? `${formatShortDate(week[0])} – ${formatShortDate(week[6])}` : view === 'month' ? `${formatShortDate(monthStart)} – ${formatShortDate(monthEnd)}` : undefined
    return { title, range }
}
