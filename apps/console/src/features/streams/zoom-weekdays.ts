/** Zoom weekly recurrence uses 1 (Sunday) to 7 (Saturday), comma separated. */
export const ZOOM_WEEKDAYS = [
  { value: '1', label: 'Su', name: 'Sunday' },
  { value: '2', label: 'Mo', name: 'Monday' },
  { value: '3', label: 'Tu', name: 'Tuesday' },
  { value: '4', label: 'We', name: 'Wednesday' },
  { value: '5', label: 'Th', name: 'Thursday' },
  { value: '6', label: 'Fr', name: 'Friday' },
  { value: '7', label: 'Sa', name: 'Saturday' },
] as const

const validDays = new Set<string>(ZOOM_WEEKDAYS.map(day => day.value))

export function parseZoomWeekdays(days: string): string[] {
  return days.split(',').map(day => day.trim()).filter(day => validDays.has(day))
}

/** Distinct, ordered, comma-separated weekdays as Zoom expects them. */
export function joinZoomWeekdays(selected: readonly string[]): string {
  return [...new Set(selected.filter(day => validDays.has(day)))].sort().join(',')
}

/** Weekday of a `YYYY-MM-DDTHH:mm` start in its own timezone, or '' while the date is incomplete. */
export function zoomWeekdayOfStart(startTime: string): string {
  const day = new Date(`${startTime.slice(0, 10)}T00:00:00Z`).getUTCDay()
  return Number.isNaN(day) ? '' : String(day + 1)
}
