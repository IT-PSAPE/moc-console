import { expect, test } from 'vitest'
import { scheduledMutationSuccessTitle } from '@/features/scheduled-messages/scheduled-message-toast'
import { scheduledSendTimezoneLabel, scheduledTimezoneLabel } from '@/features/scheduled-messages/scheduled-timezone-label'

test('success titles are terse and name the scheduled time in the workspace zone', () => {
    expect(scheduledMutationSuccessTitle('schedule.create', { startsOn: '2026-11-22T07:00:00.000Z' }, 'Africa/Johannesburg')).toBe('Message scheduled for Sun 22 Nov, 09:00')
    expect(scheduledMutationSuccessTitle('schedule.create', { eventOn: '2026-11-22T07:00:00.000Z' }, 'Africa/Johannesburg')).toBe('Message scheduled for Sun 22 Nov, 09:00')
    expect(scheduledMutationSuccessTitle('schedule.create', { sendNow: true }, 'UTC')).toBe('Message sent')
    expect(scheduledMutationSuccessTitle('occurrence.edit', {}, 'UTC')).toBe('Message updated')
    expect(scheduledMutationSuccessTitle('occurrence.delete', {}, 'UTC')).toBe('Message deleted')
    expect(scheduledMutationSuccessTitle('occurrence.send', {}, 'UTC')).toBe('Message sending')
    expect(scheduledMutationSuccessTitle('occurrence.resend', {}, 'UTC')).toBe('Message resent')
    expect(scheduledMutationSuccessTitle('commands.sync', {}, 'UTC')).toBe('Telegram commands synced')
})

test('the send time carries a short zone name evaluated at that moment', () => {
    expect(scheduledTimezoneLabel('UTC')).toBe('UTC')
    expect(scheduledTimezoneLabel('Africa/Johannesburg', new Date('2026-11-22T07:00:00Z'))).toBe('GMT+2')
    expect(scheduledSendTimezoneLabel('2026-01-15T09:00', 'America/New_York')).toBe('EST')
    expect(scheduledSendTimezoneLabel('2026-07-15T09:00', 'America/New_York')).toBe('EDT')
    expect(scheduledTimezoneLabel('Not/AZone')).toBe('Not/AZone')
})
