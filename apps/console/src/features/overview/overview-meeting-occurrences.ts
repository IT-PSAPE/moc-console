import type { ZoomMeeting } from '@moc/types/streams/zoom'
import { formatUtcIsoForDateTimeInput, parseDateTimeInputToUtcIso } from '@moc/utils/zoned-date-time'

export type OverviewMeetingOccurrence = { date: Date; endDate: Date }
const DAY = 86_400_000

function localDay(date: Date, timezone: string): Date {
  return new Date(`${formatUtcIsoForDateTimeInput(date.toISOString(), timezone).slice(0, 10)}T00:00:00Z`)
}

function matchesRecurrence(meeting: ZoomMeeting, day: Date, seed: Date): boolean {
  const interval = Math.max(1, Math.trunc(meeting.recurrenceInterval ?? 1))
  const difference = Math.round((day.getTime() - seed.getTime()) / DAY)
  if (meeting.recurrenceType === 'daily') return difference % interval === 0
  if (meeting.recurrenceType === 'weekly') {
    const weeks = Math.floor((difference + seed.getUTCDay()) / 7)
    const weekdays = meeting.recurrenceDays?.split(',').map(Number) ?? [seed.getUTCDay() + 1]
    return weeks % interval === 0 && weekdays.includes(day.getUTCDay() + 1)
  }
  const months = (day.getUTCFullYear() - seed.getUTCFullYear()) * 12 + day.getUTCMonth() - seed.getUTCMonth()
  if (months % interval !== 0) return false
  const rule = meeting.recurrenceRule
  if (rule?.monthly_week !== undefined && rule.monthly_week_day !== undefined) {
    if (day.getUTCDay() + 1 !== rule.monthly_week_day) return false
    return rule.monthly_week === -1 ? new Date(day.getTime() + 7 * DAY).getUTCMonth() !== day.getUTCMonth() : Math.floor((day.getUTCDate() - 1) / 7) + 1 === rule.monthly_week
  }
  return day.getUTCDate() === Number(meeting.recurrenceDays ?? seed.getUTCDate())
}

function isUpcoming(date: Date, endDate: Date, now: Date): boolean {
  return endDate > date ? endDate > now : date >= now
}

export function getOverviewMeetingOccurrences(meeting: ZoomMeeting, now: Date, days = 32): OverviewMeetingOccurrence[] {
  if (meeting.meetingType === 'recurring_no_fixed' || meeting.meetingType === 'instant') return []
  const timezone = meeting.timezone || 'UTC'
  const endDay = new Date(localDay(now, timezone).getTime() + Math.max(0, days) * DAY)
  if (meeting.providerOccurrences !== undefined && meeting.providerOccurrences !== null) {
    return meeting.providerOccurrences.filter(occurrence => !['deleted', 'cancelled'].includes(occurrence.status)).flatMap(occurrence => {
      const date = new Date(occurrence.startTime)
      const endDate = new Date(date.getTime() + Math.max(0, occurrence.duration) * 60_000)
      return Number.isFinite(date.getTime()) && localDay(date, timezone) < endDay && isUpcoming(date, endDate, now) ? [{ date, endDate }] : []
    }).sort((a, b) => a.date.getTime() - b.date.getTime())
  }
  if (!meeting.startTime) return []
  const seed = new Date(meeting.startTime)
  if (!Number.isFinite(seed.getTime())) return []
  const duration = Math.max(0, Number.isFinite(meeting.duration) ? meeting.duration : 0) * 60_000
  const seedEnd = new Date(seed.getTime() + duration)
  if (meeting.recurrenceType === 'none' || meeting.meetingType !== 'recurring_fixed') return isUpcoming(seed, seedEnd, now) ? [{ date: seed, endDate: seedEnd }] : []
  const seedDay = localDay(seed, timezone)
  const countLimit = (meeting.recurrenceRule?.end_times ?? 0) > 0 ? meeting.recurrenceRule!.end_times! : Infinity
  const endTime = meeting.recurrenceRule?.end_date_time ? Date.parse(meeting.recurrenceRule.end_date_time) : Infinity
  const firstDay = Number.isFinite(countLimit) ? seedDay : localDay(new Date(now.getTime() - duration), timezone)
  const startTime = formatUtcIsoForDateTimeInput(seed.toISOString(), timezone).slice(11)
  const occurrences: OverviewMeetingOccurrence[] = []
  let count = 0
  for (let day = firstDay; day < endDay && count < countLimit; day = new Date(day.getTime() + DAY)) {
    if (day < seedDay || !matchesRecurrence(meeting, day, seedDay)) continue
    const date = new Date(parseDateTimeInputToUtcIso(`${day.toISOString().slice(0, 10)}T${startTime}`, timezone))
    if (date < seed) continue
    if (date.getTime() > endTime) break
    count += 1
    const endDate = new Date(date.getTime() + duration)
    if (isUpcoming(date, endDate, now)) occurrences.push({ date, endDate })
  }
  return occurrences
}
