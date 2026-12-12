import type { ScheduledMessageDraft } from './scheduled-message-drafts'

function storageKey(owner: string): string { return `moc-scheduled-message-attempt:${owner}` }

/** Persist the reviewed attempt before sending so a reload can replay its identity. */
export function saveScheduledMessageAttempt(owner: string, draft: ScheduledMessageDraft): void {
    try { window.sessionStorage.setItem(storageKey(owner), JSON.stringify(draft)) }
    catch { throw new Error('Allow session storage before sending. Your message is kept in this form.') }
}

/** Keeps an in-progress draft for this browser session; storage failures only cost the restore. */
export function persistScheduledMessageDraft(owner: string, draft: ScheduledMessageDraft): void {
    try { window.sessionStorage.setItem(storageKey(owner), JSON.stringify(draft)) } catch { /* The draft stays in memory. */ }
}

export function readScheduledMessageAttempt(owner: string): ScheduledMessageDraft | null {
    try {
        const raw = window.sessionStorage.getItem(storageKey(owner))
        if (!raw) return null
        const draft: unknown = JSON.parse(raw)
        if (!draft || typeof draft !== 'object') return null
        const fields = draft as Record<string, unknown>
        const strings = ['idempotencyKey', 'messageType', 'body', 'groupChatId', 'threadId', 'memberSearch', 'sendMode', 'startsOn', 'frequency', 'untilOn', 'followUpAmount', 'followUpUnit']
        if (strings.some(key => typeof fields[key] !== 'string')) return null
        if (!Array.isArray(fields.attendeeIds) || fields.attendeeIds.some(id => typeof id !== 'string') || !Array.isArray(fields.attendanceGroups)) return null
        if (fields.attendanceGroups.some(group => !group || typeof group !== 'object' || !('id' in group) || typeof group.id !== 'string' || !('label' in group) || typeof group.label !== 'string')) return null
        return { ...draft as ScheduledMessageDraft, attendanceTiming: fields.attendanceTiming === 'event' ? 'event' : 'primary' }
    } catch { return null }
}

export function clearScheduledMessageAttempt(owner: string): void {
    try { window.sessionStorage.removeItem(storageKey(owner)) } catch { /* Retain the receipt if storage becomes unavailable. */ }
}
