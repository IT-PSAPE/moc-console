import type { OverviewItemKind } from '@moc/sdk/users'
import type { UpcomingScheduledMessage } from '@moc/sdk/overview'
import type { Stream } from '@moc/types/streams/stream'
import type { ZoomMeeting } from '@moc/types/streams/zoom'
import { getBrowserTimeZone } from '@moc/utils/browser-date-time'
import { isCalendarEventPast } from '@moc/utils/calendar-presentation'
import { formatDate, getRelativeDayLabel } from '@moc/utils/date-format'
import type { ScheduleData } from '../schedule/schedule-types'
import type { ScheduleAgendaGroup, ScheduleAgendaOptions } from '../schedule/schedule-agenda'
import { getOverviewMessageEntries, getOverviewStreamEntries, getOverviewWorkEntries, overviewDateKey } from './overview-agenda-records'

export type OverviewAgendaInput = {
  work: ScheduleData
  streams: Stream[]
  meetings: ZoomMeeting[]
  messages: UpcomingScheduledMessage[]
  kinds: OverviewItemKind[]
  options: ScheduleAgendaOptions
  now: Date
  timezone?: string
}

export function getOverviewAgendaGroups({ work, streams, meetings, messages, kinds, options, now, timezone = getBrowserTimeZone() }: OverviewAgendaInput): ScheduleAgendaGroup[] {
  const today = overviewDateKey(now, timezone)
  const visibleEntries = [
    ...getOverviewWorkEntries(work, options, timezone, now),
    ...getOverviewStreamEntries(streams, meetings, now, timezone),
    ...getOverviewMessageEntries(messages, timezone),
  ].filter((entry) => kinds.includes(entry.kind))
  const attention = visibleEntries.filter((entry) => entry.attention).sort((left, right) => left.date.getTime() - right.date.getTime())
  const upcoming = visibleEntries.filter((entry) => !entry.attention && (entry.ongoing || !isCalendarEventPast(entry, now)))
    .sort((left, right) => left.date.getTime() - right.date.getTime())
  const groups = new Map<string, ScheduleAgendaGroup>()
  for (const entry of upcoming) {
    const key = entry.date < now ? today : overviewDateKey(entry.date, timezone)
    let group = groups.get(key)
    if (!group) {
      // Work that started earlier is still shown under today.
      const day = entry.date < now ? now : entry.date
      const label = getRelativeDayLabel(day, { timeZone: timezone, now }) ?? formatDate(day, { timeZone: timezone, now })
      group = { key, label, items: [] }
      groups.set(key, group)
    }
    group.items.push(entry.item)
  }
  const attentionGroup: ScheduleAgendaGroup[] = attention.length ? [{ key: 'attention', label: 'Needs attention', tone: 'error', items: attention.map((entry) => entry.item) }] : []
  return [...attentionGroup, ...groups.values()]
}
