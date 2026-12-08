import { formatDateTime } from '@moc/utils/date-format'

function scheduledDateOf(data: unknown): string | null {
    if (typeof data !== 'object' || data === null) return null
    if ('eventOn' in data && typeof data.eventOn === 'string') return data.eventOn
    return 'startsOn' in data && typeof data.startsOn === 'string' ? data.startsOn : null
}

/** Terse success title for a finished scheduled-message mutation. */
export function scheduledMutationSuccessTitle(op: string, data: unknown, timezone: string): string {
    if (op === 'schedule.create') {
        const startsOn = scheduledDateOf(data)
        return startsOn ? `Message scheduled for ${formatDateTime(startsOn, { timeZone: timezone })}` : 'Message sent'
    }
    if (op === 'occurrence.edit') return 'Message updated'
    if (op === 'occurrence.delete') return 'Message deleted'
    if (op === 'occurrence.send') return 'Message sending'
    if (op === 'occurrence.resend') return 'Message resent'
    if (op === 'commands.sync') return 'Telegram commands synced'
    return 'Done'
}
