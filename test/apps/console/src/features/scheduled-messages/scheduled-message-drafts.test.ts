import { describe, expect, it } from 'vitest'
import type { ScheduledOccurrence, ScheduledSnapshot } from '@moc/notifications'
import { createScheduledMessageDraft, followUpFromMinutes, initializeScheduledMessageDraft, scheduledMessageDraftFromOccurrence, scheduledMessageDraftHasContent, resetScheduledMessageDraft, selectScheduledMessageDraft, updateScheduledMessageDraft, type ScheduledMessageDraftCache } from '@/features/scheduled-messages/scheduled-message-drafts'

describe('workspace-scoped message drafts', () => {
    it('restores each workspace draft without displaying another workspace draft', () => {
        const fallback = createScheduledMessageDraft('Africa/Johannesburg')
        let cache: ScheduledMessageDraftCache = new Map()
        cache = initializeScheduledMessageDraft(cache, 'workspace-a', 'Africa/Johannesburg')
        cache = updateScheduledMessageDraft(cache, 'workspace-a', fallback, draft => ({ ...draft, body: '<p>Workspace A</p>', attendeeIds: ['member-a'] }))
        cache = initializeScheduledMessageDraft(cache, 'workspace-b', 'Europe/London')

        expect(selectScheduledMessageDraft(cache, 'workspace-b', fallback).body).toBe('<p></p>')
        expect(selectScheduledMessageDraft(cache, 'workspace-a', fallback)).toMatchObject({ body: '<p>Workspace A</p>', attendeeIds: ['member-a'] })
        expect(selectScheduledMessageDraft(cache, 'workspace-c', fallback)).toBe(fallback)
        expect(initializeScheduledMessageDraft(cache, 'workspace-a', 'UTC')).toBe(cache)
    })

    it('resets only the selected workspace draft', () => {
        const fallback = createScheduledMessageDraft('Africa/Johannesburg')
        let cache = initializeScheduledMessageDraft(new Map(), 'workspace-a', 'Africa/Johannesburg')
        cache = updateScheduledMessageDraft(cache, 'workspace-a', fallback, draft => ({ ...draft, body: '<p>Keep A</p>' }))
        cache = initializeScheduledMessageDraft(cache, 'workspace-b', 'Europe/London')
        cache = resetScheduledMessageDraft(cache, 'workspace-b', fallback, 'Europe/London')

        expect(selectScheduledMessageDraft(cache, 'workspace-a', fallback).body).toBe('<p>Keep A</p>')
        expect(selectScheduledMessageDraft(cache, 'workspace-b', fallback).body).toBe('<p></p>')
    })
})

describe('draft protection and duplication', () => {
    it('treats a draft as worth protecting once it has text or attendees', () => {
        const empty = createScheduledMessageDraft('UTC')
        expect(scheduledMessageDraftHasContent(empty)).toBe(false)
        expect(scheduledMessageDraftHasContent({ ...empty, body: '<p>&nbsp;</p>' })).toBe(false)
        expect(scheduledMessageDraftHasContent({ ...empty, body: '<p>Hello</p>' })).toBe(true)
        expect(scheduledMessageDraftHasContent({ ...empty, attendeeIds: ['member'] })).toBe(true)
    })

    it('converts follow-up minutes to the largest exact unit, rounding partial hours up', () => {
        expect(followUpFromMinutes(2880)).toEqual({ followUpAmount: '2', followUpUnit: 'days' })
        expect(followUpFromMinutes(120)).toEqual({ followUpAmount: '2', followUpUnit: 'hours' })
        expect(followUpFromMinutes(90)).toEqual({ followUpAmount: '2', followUpUnit: 'hours' })
        expect(followUpFromMinutes(5)).toEqual({ followUpAmount: '1', followUpUnit: 'hours' })
    })

    it('duplicates an occurrence into a fresh draft with the original destination and a new identity', () => {
        const occurrence = { id: 'o1', schedule_id: 's1', message_type: 'attendance', body: '<p>Rehearsal</p>', attendee_ids: ['a', 'b'], attendance_groups: [{ id: 'g1', label: 'Group 1' }], follow_up_minutes: 1440, post_role: 'primary', send_on: '2026-11-22T07:00:00.000Z' } as ScheduledOccurrence
        const snapshot = { workspaceTimezone: 'UTC', occurrences: [occurrence], schedules: [{ id: 's1', group_chat_id: '-100', thread_id: 7, follow_up_minutes: null, timezone: 'UTC' }], members: [], memberTypes: [], groups: [] } as unknown as ScheduledSnapshot
        const copy = scheduledMessageDraftFromOccurrence(occurrence, snapshot, 'UTC')
        expect(copy).toMatchObject({ messageType: 'attendance', body: '<p>Rehearsal</p>', attendeeIds: ['a', 'b'], groupChatId: '-100', threadId: '7', followUpAmount: '1', followUpUnit: 'days', sendMode: 'scheduled', frequency: 'once' })
        expect(copy.attendeeIds).not.toBe(occurrence.attendee_ids)
        expect(copy.idempotencyKey).toBeTruthy()
    })
})
