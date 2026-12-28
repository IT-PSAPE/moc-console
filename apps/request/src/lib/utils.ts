import { formatUtcIsoForDateTimeInput } from '@moc/utils/zoned-date-time'
import { formatDateTime } from '@moc/utils/date-format'
import { resolveBrowserDateTimeInput } from '@moc/utils/browser-date-time'

/** What a visitor typed into a date and time field, as text; empty until it is a real moment. */
export function formatBrowserDateTimeInput(value: string): string {
  return formatDateTime(resolveBrowserDateTimeInput(value), { fallback: '' })
}

// A calendar day chosen on DateSlotPicker is a plain browser-local Date (no
// time component). These convert it to/from the 'YYYY-MM-DD' key the venue
// availability RPCs expect, without going through any time zone conversion —
// the picker's day IS the day being booked.
export function formatCalendarDateKey(date: Date): string {
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

export function parseCalendarDateKey(value: string): Date | null {
  const [year, month, day] = value.split('-').map(Number)
  if (!year || !month || !day) return null
  return new Date(year, month - 1, day)
}

export function currentCalendarDateKey(timeZone?: string, now = new Date()): string {
  if (!timeZone) return formatCalendarDateKey(now)
  return formatUtcIsoForDateTimeInput(now.toISOString(), timeZone).slice(0, 10)
}

export function isPastCalendarDay(date: Date, timeZone?: string): boolean {
  return formatCalendarDateKey(date) < currentCalendarDateKey(timeZone)
}
