import type { ZoomMeeting, ZoomProviderMeeting, ZoomRecurrenceRule } from '@moc/types/streams/zoom'
import { zoomMeetingTypeByProvider } from '@moc/types/streams/zoom-constants'
import { parseDateTimeInputToUtcIso } from './zoned-date-time.js'

const RULE_FIELDS = ['type', 'repeat_interval', 'weekly_days', 'monthly_day', 'monthly_week', 'monthly_week_day', 'end_times', 'end_date_time'] as const

type ZoomMeetingFields = Pick<ZoomMeeting, 'zoomMeetingId'> & Partial<Pick<ZoomMeeting, 'topic' | 'description' | 'meetingType' | 'startTime' | 'duration' | 'timezone' | 'joinUrl' | 'password' | 'waitingRoom' | 'muteOnEntry' | 'continuousChat' | 'recurrenceType' | 'recurrenceInterval' | 'recurrenceDays' | 'recurrenceRule' | 'providerOccurrences' | 'providerDetailsVerified'>>

export function normalizeZoomStartTime(value: string | null, timezone: string): string | null {
    if (!value) return null
    if (/z$/i.test(value) || /[+-]\d{2}:\d{2}$/.test(value)) {
        const parsed = Date.parse(value)
        return Number.isFinite(parsed) ? new Date(parsed).toISOString() : null
    }
    if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2})?$/.test(value.slice(0, 19))) return null
    return parseDateTimeInputToUtcIso(value.slice(0, 19), timezone)
}

function canonicalProviderRule(rule: ZoomRecurrenceRule, previous?: ZoomRecurrenceRule | null): ZoomRecurrenceRule {
    const merged: ZoomRecurrenceRule = { type: rule.type }
    for (const key of ['repeat_interval', 'weekly_days', 'monthly_day', 'monthly_week', 'monthly_week_day', 'end_times', 'end_date_time'] as const) {
        const value = Object.hasOwn(rule, key) ? rule[key] : previous?.type === rule.type ? previous[key] : undefined
        if (value !== undefined) Object.assign(merged, { [key]: value })
    }
    if (![1, 2, 3].includes(merged.type)) throw new Error('Zoom returned an unsupported recurrence rule')
    if (rule.end_date_time) delete merged.end_times
    else if (Object.hasOwn(rule, 'end_times')) delete merged.end_date_time
    else if (merged.end_date_time) delete merged.end_times
    if (merged.type !== 2) delete merged.weekly_days
    if (merged.type !== 3) { delete merged.monthly_day; delete merged.monthly_week; delete merged.monthly_week_day }
    if (rule.monthly_week !== undefined || rule.monthly_week_day !== undefined) delete merged.monthly_day
    else if (merged.monthly_day !== undefined) { delete merged.monthly_week; delete merged.monthly_week_day }
    return merged
}

/** A detail response is authoritative only for fields it actually supplies. Never copy host start_url. */
export function zoomMeetingFields(meeting: ZoomProviderMeeting, previous?: Partial<ZoomMeeting>): ZoomMeetingFields {
    if (!Number.isSafeInteger(meeting.id)) throw new Error('Zoom returned an invalid meeting identity')
    const fields: ZoomMeetingFields = { zoomMeetingId: meeting.id }
    const timezone = meeting.timezone ?? previous?.timezone ?? 'UTC'
    if (meeting.topic !== undefined) fields.topic = meeting.topic
    if (meeting.agenda !== undefined) fields.description = meeting.agenda
    if (meeting.type !== undefined) fields.meetingType = zoomMeetingTypeByProvider[meeting.type] ?? 'scheduled'
    if (Object.hasOwn(meeting, 'start_time')) fields.startTime = normalizeZoomStartTime(meeting.start_time ?? null, timezone)
    if (meeting.duration !== undefined) fields.duration = meeting.duration
    if (meeting.timezone !== undefined) fields.timezone = meeting.timezone
    if (Object.hasOwn(meeting, 'join_url')) fields.joinUrl = meeting.join_url ?? null
    if (Object.hasOwn(meeting, 'password')) fields.password = meeting.password ?? null
    if (meeting.settings?.waiting_room !== undefined) fields.waitingRoom = meeting.settings.waiting_room
    if (meeting.settings?.mute_upon_entry !== undefined) fields.muteOnEntry = meeting.settings.mute_upon_entry
    if (meeting.settings?.continuous_meeting_chat?.enable !== undefined) fields.continuousChat = meeting.settings.continuous_meeting_chat.enable
    if ((meeting.type === 1 || meeting.type === 2)) {
        Object.assign(fields, { recurrenceType: 'none', recurrenceInterval: null, recurrenceDays: null, recurrenceRule: null, providerOccurrences: null })
    } else if (meeting.recurrence) {
        const rule = canonicalProviderRule(meeting.recurrence, previous?.recurrenceRule)
        fields.recurrenceRule = rule
        fields.recurrenceType = ({ 1: 'daily', 2: 'weekly', 3: 'monthly' } as const)[rule.type]
        fields.recurrenceInterval = rule.repeat_interval ?? 1
        fields.recurrenceDays = rule.type === 2 ? rule.weekly_days ?? '1' : rule.type === 3 && rule.monthly_week === undefined ? String(rule.monthly_day ?? 1) : null
    }
    if (meeting.occurrences === undefined && previous && ((fields.startTime !== undefined && (fields.startTime === null ? previous.startTime != null : Date.parse(fields.startTime) !== Date.parse(previous.startTime ?? ''))) || (fields.recurrenceRule && RULE_FIELDS.some(key => fields.recurrenceRule?.[key] !== previous.recurrenceRule?.[key])))) fields.providerOccurrences = null
    if (meeting.occurrences !== undefined) fields.providerOccurrences = meeting.occurrences.flatMap(occurrence => {
        const startTime = normalizeZoomStartTime(occurrence.start_time, timezone)
        return startTime ? [{ occurrenceId: String(occurrence.occurrence_id), startTime, duration: occurrence.duration ?? meeting.duration ?? previous?.duration ?? 60, status: occurrence.status ?? 'available' }] : []
    })
    return fields
}

/** Snake-case persistence whitelist shared by Console and cron. Omission remains omission. */
export function zoomMeetingPersistenceFields(fields: Partial<ZoomMeeting>): Record<string, unknown> {
    const mapping = { zoomMeetingId: 'zoom_meeting_id', topic: 'topic', description: 'description', meetingType: 'meeting_type', startTime: 'start_time', duration: 'duration', timezone: 'timezone', joinUrl: 'join_url', password: 'password', recurrenceType: 'recurrence_type', recurrenceInterval: 'recurrence_interval', recurrenceDays: 'recurrence_days', recurrenceRule: 'recurrence_rule', providerOccurrences: 'provider_occurrences', waitingRoom: 'waiting_room', muteOnEntry: 'mute_on_entry', continuousChat: 'continuous_chat', providerDetailsVerified: 'provider_details_verified' } as const
    return Object.fromEntries(Object.entries(mapping).flatMap(([key, column]) => {
        const value = fields[key as keyof typeof mapping]
        return value === undefined ? [] : [[column, value]]
    }))
}


export function assertZoomMeetingDetail(meeting: ZoomProviderMeeting, expectedId: number): void {
    if (meeting.id !== expectedId || !Number.isSafeInteger(meeting.id)) throw new Error('Zoom returned a different meeting identity')
    if (meeting.type === 8 && !meeting.recurrence) throw new Error('The recurring meeting details are incomplete; refresh Zoom meetings before editing')
}

export function hasCompleteZoomCreateDetails(meeting: ZoomProviderMeeting): boolean {
    const rule = meeting.recurrence
    const recurringDetails = meeting.type !== 8 || Boolean(rule && rule.repeat_interval !== undefined
        && (rule.end_times !== undefined || rule.end_date_time)
        && (rule.type === 1 || (rule.type === 2 && rule.weekly_days !== undefined)
            || (rule.type === 3 && (rule.monthly_day !== undefined || (rule.monthly_week !== undefined && rule.monthly_week_day !== undefined)))))
    return meeting.type !== undefined && meeting.topic !== undefined && meeting.agenda !== undefined
        && Object.hasOwn(meeting, 'start_time') && meeting.duration !== undefined && meeting.timezone !== undefined
        && Object.hasOwn(meeting, 'password') && meeting.settings?.waiting_room !== undefined
        && meeting.settings?.mute_upon_entry !== undefined && meeting.settings?.continuous_meeting_chat?.enable !== undefined
        && recurringDetails
}

export function zoomMeetingReconciliationWarning(verified: boolean | undefined): string | null {
    return verified === false ? 'Zoom created this meeting, but its provider details have not been verified. Refresh Zoom meetings before editing recurrence or participant settings.' : null
}
