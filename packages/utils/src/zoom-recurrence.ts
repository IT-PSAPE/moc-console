import type { ZoomRecurrenceRule, ZoomRecurrenceType } from '@moc/types/streams/zoom'
import { formatUtcIsoForDateTimeInput } from './zoned-date-time.js'

type CanonicalZoomRecurrence = { recurrenceType: ZoomRecurrenceType; recurrenceInterval: number | null; recurrenceDays: string | null; rule: ZoomRecurrenceRule | null }

/** Resolve blank day controls once; the same explicit rule goes to Zoom and local projections. */
export function canonicalZoomRecurrence(type: ZoomRecurrenceType, interval: number | null, days: string | null, startTime: string, timezone: string, policy?: ZoomRecurrenceRule | null): CanonicalZoomRecurrence {
    if (type === 'none') return { recurrenceType: type, recurrenceInterval: null, recurrenceDays: null, rule: null }
    const providerTypes = { daily: 1, weekly: 2, monthly: 3 } as const
    const maximum = { daily: 99, weekly: 50, monthly: 10 }[type]
    const repeat = interval ?? 1
    if (!maximum || !Number.isInteger(repeat) || repeat < 1 || repeat > maximum) throw new Error(`Choose a valid ${type} repeat interval`)
    const date = formatUtcIsoForDateTimeInput(startTime, timezone).slice(0, 10)
    const seed = new Date(`${date}T00:00:00Z`)
    if (!Number.isFinite(seed.getTime())) throw new Error('Choose a valid recurrence start date')
    const rule: ZoomRecurrenceRule = { type: providerTypes[type], repeat_interval: repeat }
    let recurrenceDays: string | null = null
    if (type === 'weekly') {
        const input = days?.trim() || String(seed.getUTCDay() + 1)
        const selected = input.split(',').map(day => day.trim())
        if (selected.some(day => !/^[1-7]$/.test(day)) || new Set(selected).size !== selected.length) throw new Error('Choose distinct weekdays from 1 (Sunday) to 7 (Saturday)')
        recurrenceDays = selected.sort().join(',')
        rule.weekly_days = recurrenceDays
    }
    if (type === 'monthly') {
        recurrenceDays = days?.trim() || String(seed.getUTCDate())
        if (!/^(?:[1-9]|[12]\d|3[01])$/.test(recurrenceDays)) throw new Error('Choose one monthly day from 1 to 31')
        rule.monthly_day = Number(recurrenceDays)
    }
    if (policy?.end_date_time) rule.end_date_time = policy.end_date_time
    else rule.end_times = policy?.end_times ?? 0
    return { recurrenceType: type, recurrenceInterval: repeat, recurrenceDays, rule }
}
