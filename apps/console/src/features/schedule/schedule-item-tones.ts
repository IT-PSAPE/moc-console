import type { ScheduleAgendaItem } from './schedule-agenda'

/** Leading icon tile colours, one hue per kind of work, so the agenda scans at a glance. */
export const scheduleItemTones: Record<ScheduleAgendaItem['kind'], string> = {
  request: 'bg-utility-blue-50 text-utility-blue-700',
  'equipment-checkout': 'bg-warning text-warning',
  'equipment-return': 'bg-warning text-warning',
  venue: 'bg-utility-purple-50 text-utility-purple-700',
  stream: 'bg-brand text-brand',
  meeting: 'bg-success text-success',
  message: 'bg-utility-yellow-50 text-utility-yellow-700',
}

export const scheduleAttentionTone = 'bg-error text-error'
