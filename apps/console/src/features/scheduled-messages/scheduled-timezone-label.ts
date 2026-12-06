import { validatedDateTimeInputToUtcIso } from '@moc/utils/zoned-date-time'

/** Short zone name for a send time (`GMT+2`, `UTC`, `EST`), evaluated at that moment so daylight saving is right. */
export function scheduledTimezoneLabel(timezone: string, at: Date = new Date()): string {
    try {
        const parts = new Intl.DateTimeFormat('en-US', { timeZone: timezone, timeZoneName: 'short' }).formatToParts(at)
        return parts.find(part => part.type === 'timeZoneName')?.value ?? timezone
    } catch {
        return timezone
    }
}

/** Zone name for a `YYYY-MM-DDTHH:mm` send time typed in `timezone`; falls back to now while the value is incomplete. */
export function scheduledSendTimezoneLabel(startsOn: string, timezone: string): string {
    const iso = validatedDateTimeInputToUtcIso(startsOn, timezone)
    return scheduledTimezoneLabel(timezone, iso ? new Date(iso) : new Date())
}
