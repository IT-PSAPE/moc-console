import { formatDateTime } from '@moc/utils/date-format'

function startsOnOf(data: unknown): string | null {
    if (typeof data !== 'object' || data === null || !('startsOn' in data)) return null
    return typeof data.startsOn === 'string' ? data.startsOn : null
}

/** Terse success title for a finished scheduled-message mutation. */
export function scheduledMutationSuccessTitle(op: string, data: unknown, timezone: string): string {
    if (op === 'schedule.create') {
        const startsOn = startsOnOf(data)
        return startsOn ? `Message scheduled for ${formatDateTime(startsOn, { timeZone: timezone })}` : 'Message sent'
    }
    if (op === 'occurrence.edit') return 'Message updated'
    if (op === 'occurrence.delete') return 'Message deleted'
    if (op === 'occurrence.send') return 'Message sending'
    if (op === 'occurrence.resend') return 'Message resent'
    if (op === 'commands.sync') return 'Telegram commands synced'
    return 'Done'
}
