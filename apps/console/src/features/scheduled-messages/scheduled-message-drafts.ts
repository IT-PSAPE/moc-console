import { formatUtcIsoForDateTimeInput } from '@moc/utils/zoned-date-time'
import type { ScheduledOccurrence, ScheduledSnapshot } from '@moc/notifications'
import { messageBodyHasText, type NewMessageDraft } from './scheduled-message-payload'
import { editValueForOccurrence } from './scheduled-message-view-model'

export type ScheduledMessageDraft = NewMessageDraft & { memberSearch: string; hasCustomStart?: boolean }
export type ScheduledMessageDraftCache = ReadonlyMap<string, ScheduledMessageDraft>

export function createScheduledMessageDraft(timezone: string): ScheduledMessageDraft {
    return {
        idempotencyKey: crypto.randomUUID(),
        messageType: 'announcement',
        body: '<p></p>',
        attendanceGroups: [],
        attendeeIds: [],
        memberSearch: '',
        groupChatId: '',
        threadId: '',
        sendMode: 'scheduled',
        startsOn: formatUtcIsoForDateTimeInput(new Date(Date.now() + 3600_000).toISOString(), timezone),
        attendanceTiming: 'event',
        hasCustomStart: false,
        frequency: 'once',
        untilOn: '',
        followUpAmount: '24',
        followUpUnit: 'hours',
    }
}

export function initializeScheduledMessageDraft(cache: ScheduledMessageDraftCache, workspaceId: string, timezone: string): ScheduledMessageDraftCache {
    if (cache.has(workspaceId)) return cache
    const next = new Map(cache)
    next.set(workspaceId, createScheduledMessageDraft(timezone))
    return next
}

export function updateScheduledMessageDraft(cache: ScheduledMessageDraftCache, workspaceId: string, fallback: ScheduledMessageDraft, update: (draft: ScheduledMessageDraft) => ScheduledMessageDraft): ScheduledMessageDraftCache {
    const next = new Map(cache)
    next.set(workspaceId, update(cache.get(workspaceId) ?? fallback))
    return next
}

export function resetScheduledMessageDraft(cache: ScheduledMessageDraftCache, workspaceId: string, fallback: ScheduledMessageDraft, timezone: string): ScheduledMessageDraftCache {
    return updateScheduledMessageDraft(cache, workspaceId, fallback, () => createScheduledMessageDraft(timezone))
}

export function selectScheduledMessageDraft(cache: ScheduledMessageDraftCache, workspaceId: string | null, fallback: ScheduledMessageDraft): ScheduledMessageDraft {
    return workspaceId ? cache.get(workspaceId) ?? fallback : fallback
}

/** A draft is worth protecting once it has message text or chosen attendees. */
export function scheduledMessageDraftHasContent(draft: ScheduledMessageDraft): boolean {
    return messageBodyHasText(draft.body) || draft.attendeeIds.length > 0 || draft.attendanceGroups.length > 0
}

export function followUpFromMinutes(minutes: number): Pick<ScheduledMessageDraft, 'followUpAmount' | 'followUpUnit'> {
    if (minutes >= 1440 && minutes % 1440 === 0) return { followUpAmount: String(minutes / 1440), followUpUnit: 'days' }
    return { followUpAmount: String(Math.max(1, Math.ceil(minutes / 60))), followUpUnit: 'hours' }
}

/** A fresh draft that copies a sent or scheduled message, ready to be sent at a new time. */
export function scheduledMessageDraftFromOccurrence(occurrence: ScheduledOccurrence, snapshot: ScheduledSnapshot, timezone: string): ScheduledMessageDraft {
    const schedule = snapshot.schedules.find(item => item.id === occurrence.schedule_id)
    const minutes = Number(editValueForOccurrence('followUpMinutes', occurrence, snapshot))
    return {
        ...createScheduledMessageDraft(timezone),
        messageType: occurrence.message_type,
        body: occurrence.body,
        attendanceGroups: occurrence.attendance_groups.map(group => ({ ...group })),
        attendeeIds: [...occurrence.attendee_ids],
        groupChatId: schedule?.group_chat_id ?? '',
        threadId: schedule?.thread_id == null ? '' : String(schedule.thread_id),
        ...(occurrence.message_type === 'attendance' && Number.isFinite(minutes) && minutes > 0 ? followUpFromMinutes(minutes) : {}),
    }
}
