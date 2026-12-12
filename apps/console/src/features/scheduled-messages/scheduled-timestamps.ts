import type { ScheduledOccurrence, ScheduledSnapshot } from '@moc/notifications'
import { formatUtcIsoForDateTimeInput, validatedDateTimeInputToUtcIso } from '@moc/utils/zoned-date-time'

export type ScheduledRescheduleField = 'sendOn' | 'eventOn'

export function scheduledTimestamp(value: string, timezone: string): string {
    const iso = validatedDateTimeInputToUtcIso(value, timezone)
    if (!iso) throw new Error('Choose a valid date and time in the workspace timezone')
    return iso
}

export function attendanceFollowUp(occurrence: ScheduledOccurrence, snapshot: ScheduledSnapshot): ScheduledOccurrence | undefined {
    return snapshot.occurrences.find(item => item.parent_occurrence_id === occurrence.id && item.post_role === 'follow_up')
}

export function scheduledRescheduleField(occurrence: ScheduledOccurrence, snapshot: ScheduledSnapshot): ScheduledRescheduleField | null {
    if (occurrence.legacy_closed || occurrence.state !== 'scheduled') return null
    if (occurrence.post_role === 'follow_up') {
        const parent = snapshot.occurrences.find(item => item.id === occurrence.parent_occurrence_id)
        return occurrence.message_type === 'attendance' && parent?.state !== 'sending' ? 'eventOn' : null
    }
    const followUp = attendanceFollowUp(occurrence, snapshot)
    if (occurrence.message_type !== 'attendance' || !followUp) return 'sendOn'
    return followUp.state === 'scheduled' && !followUp.legacy_closed ? 'eventOn' : null
}

export function rescheduleDateInput(field: ScheduledRescheduleField, occurrence: ScheduledOccurrence, snapshot: ScheduledSnapshot): string {
    const schedule = snapshot.schedules.find(item => item.id === occurrence.schedule_id)
    const followUp = field === 'eventOn' && occurrence.post_role === 'primary' ? attendanceFollowUp(occurrence, snapshot) : null
    return formatUtcIsoForDateTimeInput(followUp?.send_on ?? occurrence.send_on, schedule?.timezone ?? snapshot.workspaceTimezone)
}
