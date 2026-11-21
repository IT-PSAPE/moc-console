import type { CalendarEvent } from '@moc/ui/components/display/calendar'
import { getCalendarDateKey } from '@moc/utils/calendar-date-range'
import { getBrowserTimeZone } from '@moc/utils/browser-date-time'
import { formatDate, formatShortDate, formatTime } from '@moc/utils/date-format'
import { formatTimeRange } from '@moc/utils/date-format-range'
import { getAgendaGroups } from './schedule-events'
import type { ScheduleEvent, ScheduleItemKind } from './schedule-types'
import { getAttentionReason } from './work-attention'

export type ScheduleAgendaItem = {
  id: string
  title: string
  kind: ScheduleItemKind | 'stream' | 'meeting' | 'message'
  href: string
  timeLabel: string
  detail: string
  accessibleLabel: string
  color: CalendarEvent['color']
  /** Compact reason the item needs attention, e.g. `Overdue · due Fri 20 Nov`. */
  attention?: string
}
export type ScheduleAgendaGroup = {
  key: string
  label: string
  relativeLabel?: 'Today'
  tone?: 'error'
  items: ScheduleAgendaItem[]
}
export type ScheduleAgendaContext = { now?: Date; timezone?: string }
export type ScheduleAgendaLabelOption = { value: string; label: string }
export type ScheduleAgendaOptions = { categories: ScheduleAgendaLabelOption[]; venues: ScheduleAgendaLabelOption[]; venueEvents: ScheduleAgendaLabelOption[] }
const kindLabels: Record<ScheduleItemKind, string> = {
  request: 'Request', 'equipment-checkout': 'Equipment collection', 'equipment-return': 'Equipment return', venue: 'Venue booking',
}

function getTimeLabel(event: CalendarEvent): string {
  if (event.allDay) return 'All day'
  if (!event.endDate || !Number.isFinite(event.endDate.getTime()) || event.endDate <= event.date) return formatTime(event.date)
  if (getCalendarDateKey(event.date) === getCalendarDateKey(event.endDate)) return formatTimeRange(event.date, event.endDate)
  return `${formatTime(event.date)} → ${formatShortDate(event.endDate)} ${formatTime(event.endDate)}`
}

function getDetail(item: ScheduleEvent, options: ScheduleAgendaOptions): string {
  const parts = [kindLabels[item.kind]]
  if (item.type === 'request') {
    const category = options.categories.find(option => option.value === item.category)
    if (category) parts.push(category.label)
  }
  if (item.type === 'venue') {
    const venue = options.venues.find(option => option.value === item.venueId)
    const event = options.venueEvents.find(option => option.value === item.eventId)
    if (venue) parts.push(venue.label)
    if (event) parts.push(event.label)
  }
  return parts.join(' · ')
}

export function getScheduleEventItem(event: CalendarEvent<ScheduleEvent>, options: ScheduleAgendaOptions, { now = new Date(), timezone = getBrowserTimeZone() }: ScheduleAgendaContext = {}): ScheduleAgendaItem | null {
  const data = event.data
  if (!data) return null
  const timeLabel = getTimeLabel(event)
  const detail = getDetail(data, options)
  const attention = data.attention ? getAttentionReason(data.attention, now, timezone) : undefined
  const accessibleLabel = `${data.title}, ${attention ? `${attention}, ` : ''}${timeLabel}, ${detail}`
  return { id: event.id ?? `${data.kind}:${data.id}:${event.date.toISOString()}`, title: data.title, kind: data.kind, href: data.href, timeLabel, detail, color: event.color, accessibleLabel, ...(attention ? { attention } : {}) }
}

function compareEvents(left: CalendarEvent, right: CalendarEvent): number {
  return Number(Boolean(right.allDay)) - Number(Boolean(left.allDay)) || left.date.getTime() - right.date.getTime()
}

function isOverdueEvent(event: CalendarEvent<ScheduleEvent>): boolean {
  return event.data?.attention?.overdue === true
}

function getItems(events: CalendarEvent<ScheduleEvent>[], options: ScheduleAgendaOptions, context: ScheduleAgendaContext): ScheduleAgendaItem[] {
  return events.flatMap(event => {
    const item = getScheduleEventItem(event, options, context)
    return item ? [item] : []
  })
}

function sortByDate(events: CalendarEvent<ScheduleEvent>[]): CalendarEvent<ScheduleEvent>[] {
  return [...events].sort((left, right) => left.date.getTime() - right.date.getTime())
}

function getOverdueGroup(events: CalendarEvent<ScheduleEvent>[], options: ScheduleAgendaOptions, today: Date, context: ScheduleAgendaContext): ScheduleAgendaGroup[] {
  const items = sortByDate(events).flatMap(event => {
    const item = getScheduleEventItem(event, options, context)
    if (!item) return []
    if (item.attention) return [item]
    const dateLabel = formatDate(event.date, { now: today })
    return [{ ...item, detail: `${dateLabel} · ${item.detail}`, accessibleLabel: `${item.accessibleLabel}, ${dateLabel}` }]
  })
  return items.length ? [{ key: 'overdue', label: 'Overdue', tone: 'error', items }] : []
}

/** Overdue work first, then upcoming days; finished past days are not listed. */
export function getScheduleAgendaGroups(events: CalendarEvent<ScheduleEvent>[], options: ScheduleAgendaOptions, today = new Date(), context: ScheduleAgendaContext = { now: today }): ScheduleAgendaGroup[] {
  const todayKey = getCalendarDateKey(today)
  const todayStart = new Date(today.getFullYear(), today.getMonth(), today.getDate()).getTime()
  const overdue: CalendarEvent<ScheduleEvent>[] = []
  const groups: ScheduleAgendaGroup[] = []
  for (const group of getAgendaGroups(events, today)) {
    const isPastDay = group.date.getTime() < todayStart
    const upcoming = group.events.filter(event => !isPastDay && !isOverdueEvent(event))
    overdue.push(...group.events.filter(event => isPastDay || isOverdueEvent(event)))
    const items = getItems(upcoming.sort(compareEvents), options, context)
    if (!items.length) continue
    const key = getCalendarDateKey(group.date)
    groups.push({ key, label: formatDate(group.date, { now: today }), relativeLabel: key === todayKey ? 'Today' : undefined, items })
  }
  return [...getOverdueGroup(overdue, options, today, context), ...groups]
}

/** Search results across every loaded event: overdue first, upcoming ascending, then earlier days newest first. */
export function getScheduleSearchGroups(events: CalendarEvent<ScheduleEvent>[], options: ScheduleAgendaOptions, today = new Date(), context: ScheduleAgendaContext = { now: today }): ScheduleAgendaGroup[] {
  const todayKey = getCalendarDateKey(today)
  const todayStart = new Date(today.getFullYear(), today.getMonth(), today.getDate()).getTime()
  const overdue = events.filter(isOverdueEvent)
  const days = getAgendaGroups(events.filter(event => !isOverdueEvent(event)))
  const upcoming = days.filter(day => day.date.getTime() >= todayStart)
  const earlier = days.filter(day => day.date.getTime() < todayStart).reverse()
  const groups = [...upcoming, ...earlier].map<ScheduleAgendaGroup>(day => {
    const key = getCalendarDateKey(day.date)
    return { key, label: formatDate(day.date, { now: today }), relativeLabel: key === todayKey ? 'Today' : undefined, items: getItems([...day.events].sort(compareEvents), options, context) }
  })
  return [...getOverdueGroup(overdue, options, today, context), ...groups.filter(group => group.items.length)]
}
