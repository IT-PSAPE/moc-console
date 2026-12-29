import type { CalendarView } from '@moc/sdk/users'

export const calendarViewOptions: { value: CalendarView; label: string }[] = [
  { value: 'day', label: 'Day' },
  { value: 'week', label: 'Week' },
  { value: 'month', label: 'Month' },
  { value: 'agenda', label: 'Agenda' },
]

export function getCalendarView(value: string | null, fallback: CalendarView): CalendarView {
  return calendarViewOptions.find(option => option.value === value)?.value ?? fallback
}
