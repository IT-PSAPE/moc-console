import { formatDateTime, formatShortDate, formatTime, getDayKey, toDate, type DateFormatOptions, type DateInput } from './date-format'

/** `07:00–13:00`; just the start when there is no later end. */
export function formatTimeRange(start: DateInput, end: DateInput, options?: DateFormatOptions): string {
    const startDate = toDate(start)
    const endDate = toDate(end)
    if (!startDate) return options?.fallback ?? 'Not set'
    if (!endDate || endDate <= startDate) return formatTime(startDate, options)
    return `${formatTime(startDate, options)}–${formatTime(endDate, options)}`
}

/**
 * Same day: `27 Nov, 07:00–13:00`. Across days: `21 Nov 14:00 → 23 Nov 12:00`.
 * Without a later end it falls back to a single date and time.
 */
export function formatDateTimeRange(start: DateInput, end: DateInput, options?: DateFormatOptions): string {
    const startDate = toDate(start)
    const endDate = toDate(end)
    if (!startDate) return options?.fallback ?? 'Not set'
    if (!endDate || endDate <= startDate) return formatDateTime(startDate, options)
    if (getDayKey(startDate, options?.timeZone) === getDayKey(endDate, options?.timeZone)) {
        return `${formatShortDate(startDate, options)}, ${formatTimeRange(startDate, endDate, options)}`
    }
    return `${formatShortDate(startDate, options)} ${formatTime(startDate, options)} → ${formatShortDate(endDate, options)} ${formatTime(endDate, options)}`
}
