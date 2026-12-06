import { validatedDateTimeInputToUtcIso } from '@moc/utils/zoned-date-time'

export function scheduledTimestamp(value: string, timezone: string): string {
    const iso = validatedDateTimeInputToUtcIso(value, timezone)
    if (!iso) throw new Error('Choose a valid date and time in the workspace timezone')
    return iso
}
