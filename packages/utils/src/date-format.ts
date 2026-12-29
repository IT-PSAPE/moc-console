/**
 * The single display format for dates and times across the apps:
 * 24-hour zero-padded times (`09:00`) and short dates (`Sat 22 Nov`), with the
 * year added only when it is not the current year. Pass `timeZone` to render in
 * the workspace zone; it defaults to the browser's zone.
 */
export type DateInput = Date | string | number | null | undefined

/** True for a civil day with no time of day or time zone attached. */
export function isDateOnly(value: string): boolean {
    return /^\d{4}-\d{2}-\d{2}$/.test(value)
}

export type DateFormatOptions = {
    timeZone?: string
    /** Reference "current" moment, used to decide whether the year is shown. */
    now?: Date
    /** Returned when the value is missing or not a valid date. */
    fallback?: string
    /** Adds the zone to a time (`09:00 GMT+2`), for a time that belongs to another place. */
    showZone?: boolean
}

type Parts = { weekday: string; day: string; month: string; year: string; hour: string; minute: string }

const formatters = new Map<string, Intl.DateTimeFormat>()

function getFormatter(timeZone: string | undefined): Intl.DateTimeFormat {
    const key = timeZone ?? ''
    const cached = formatters.get(key)
    if (cached) return cached
    let formatter: Intl.DateTimeFormat
    try {
        formatter = new Intl.DateTimeFormat('en-US', { timeZone, weekday: 'short', day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
    } catch {
        formatter = getFormatter('UTC')
    }
    formatters.set(key, formatter)
    return formatter
}

export function toDate(value: DateInput): Date | null {
    if (value === null || value === undefined || value === '') return null
    const date = value instanceof Date ? value : new Date(value)
    return Number.isFinite(date.getTime()) ? date : null
}

export function getDateParts(date: Date, timeZone?: string): Parts {
    const parts: Parts = { weekday: '', day: '', month: '', year: '', hour: '', minute: '' }
    for (const part of getFormatter(timeZone).formatToParts(date)) {
        if (part.type in parts) parts[part.type as keyof Parts] = part.value
    }
    if (parts.hour === '24') parts.hour = '00'
    return parts
}

const dayFormatters = new Map<string, Intl.DateTimeFormat>()

/** Civil day key (`YYYY-MM-DD`) of an instant in a zone. */
export function getDayKey(date: Date, timeZone?: string): string {
    const key = timeZone ?? ''
    let formatter = dayFormatters.get(key)
    if (!formatter) {
        try {
            formatter = new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' })
        } catch {
            formatter = new Intl.DateTimeFormat('en-CA', { timeZone: 'UTC', year: 'numeric', month: '2-digit', day: '2-digit' })
        }
        dayFormatters.set(key, formatter)
    }
    return formatter.format(date)
}

const zoneFormatters = new Map<string, Intl.DateTimeFormat>()

function getZoneName(date: Date, timeZone: string | undefined): string {
    const key = timeZone ?? ''
    let formatter = zoneFormatters.get(key)
    if (!formatter) {
        try {
            formatter = new Intl.DateTimeFormat('en-US', { timeZone, timeZoneName: 'shortOffset' })
        } catch {
            formatter = new Intl.DateTimeFormat('en-US', { timeZone: 'UTC', timeZoneName: 'shortOffset' })
        }
        zoneFormatters.set(key, formatter)
    }
    return formatter.formatToParts(date).find(part => part.type === 'timeZoneName')?.value ?? ''
}

function renderTime({ date, parts }: { date: Date; parts: Parts }, options: DateFormatOptions | undefined): string {
    const time = `${parts.hour}:${parts.minute}`
    return options?.showZone ? `${time} ${getZoneName(date, options.timeZone)}` : time
}

function renderDate(parts: Parts, withWeekday: boolean, showYear: boolean): string {
    const base = `${parts.day} ${parts.month}`
    const dated = withWeekday ? `${parts.weekday} ${base}` : base
    return showYear ? `${dated} ${parts.year}` : dated
}

function resolve(value: DateInput, options: DateFormatOptions | undefined): { date: Date; parts: Parts; showYear: boolean } | null {
    const date = toDate(value)
    if (!date) return null
    const parts = getDateParts(date, options?.timeZone)
    const currentYear = getDateParts(options?.now ?? new Date(), options?.timeZone).year
    return { date, parts, showYear: parts.year !== currentYear }
}

function fallbackOf(options: DateFormatOptions | undefined): string {
    return options?.fallback ?? 'Not set'
}

/** `09:00` */
export function formatTime(value: DateInput, options?: DateFormatOptions): string {
    const resolved = resolve(value, options)
    return resolved ? renderTime(resolved, options) : fallbackOf(options)
}

/** `Sat 22 Nov`, or `Sat 22 Nov 2027` outside the current year. */
export function formatDate(value: DateInput, options?: DateFormatOptions): string {
    const resolved = resolve(value, options)
    return resolved ? renderDate(resolved.parts, true, resolved.showYear) : fallbackOf(options)
}

/** `22 Nov`, or `22 Nov 2027` outside the current year. */
export function formatShortDate(value: DateInput, options?: DateFormatOptions): string {
    const resolved = resolve(value, options)
    return resolved ? renderDate(resolved.parts, false, resolved.showYear) : fallbackOf(options)
}

/** `Sat 22 Nov, 09:00` */
export function formatDateTime(value: DateInput, options?: DateFormatOptions): string {
    const resolved = resolve(value, options)
    return resolved ? `${renderDate(resolved.parts, true, resolved.showYear)}, ${renderTime(resolved, options)}` : fallbackOf(options)
}

export function formatDateOrDateTime(value: DateInput, options?: DateFormatOptions): string {
    if (typeof value !== 'string' || !isDateOnly(value)) return formatDateTime(value, options)
    const today = getDayKey(options?.now ?? new Date(), options?.timeZone)
    return formatDate(value, { ...options, now: new Date(today), timeZone: 'UTC' })
}

/** `Saturday 22 November 2026`, for headings and accessible labels. */
export function formatLongDate(value: DateInput, options?: DateFormatOptions): string {
    const date = toDate(value)
    if (!date) return fallbackOf(options)
    const long = new Intl.DateTimeFormat('en-US', { timeZone: options?.timeZone, weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }).formatToParts(date)
    const pick = (type: string): string => long.find(part => part.type === type)?.value ?? ''
    return `${pick('weekday')} ${pick('day')} ${pick('month')} ${pick('year')}`
}

/** `November 2026` */
export function formatMonthYear(value: DateInput, options?: DateFormatOptions): string {
    const date = toDate(value)
    if (!date) return fallbackOf(options)
    return new Intl.DateTimeFormat('en-US', { timeZone: options?.timeZone, month: 'long', year: 'numeric' }).format(date)
}

/** `Today`, `Tomorrow` or `Yesterday`; `null` for any other day. */
export function getRelativeDayLabel(value: DateInput, options?: DateFormatOptions): 'Today' | 'Tomorrow' | 'Yesterday' | null {
    const date = toDate(value)
    if (!date) return null
    const now = options?.now ?? new Date()
    const day = getDayKey(date, options?.timeZone)
    if (day === getDayKey(now, options?.timeZone)) return 'Today'
    if (day === getDayKey(new Date(now.getTime() + 86_400_000), options?.timeZone)) return 'Tomorrow'
    if (day === getDayKey(new Date(now.getTime() - 86_400_000), options?.timeZone)) return 'Yesterday'
    return null
}

/** `45 min`, `2 h` or `1 h 30 min`. */
export function formatDuration(minutes: number): string {
    const hours = Math.floor(minutes / 60)
    const rest = minutes % 60
    if (hours === 0) return `${rest} min`
    return rest === 0 ? `${hours} h` : `${hours} h ${rest} min`
}
