import * as React from 'react'
import { expect, test, vi } from 'vitest'
import type { ZoomMeeting } from '@moc/types/streams/zoom'
import { HookRuntime, createMockReactModule } from '../../../../broadcast/src/features/test-hook-runtime'
import { ProviderCreateValidationError } from '../../../../../../apps/console/src/utils/provider-create-validation'

vi.doMock('@moc/ui/components/feedback/feedback-provider', () => ({ useFeedback: () => ({ toast: vi.fn() }) }))
vi.doMock('../../../../../../apps/console/src/lib/workspace-context', () => ({ useWorkspace: () => ({ currentWorkspaceId: 'workspace' }) }))
vi.doMock('../../../../../../apps/console/src/lib/auth-context', () => ({ useAuth: () => ({ user: { id: 'user' } }) }))
vi.doMock('react', () => ({ ...React, ...createMockReactModule() }))
const { useMeetingForm } = await import('../../../../../../apps/console/src/features/streams/use-meeting-form')

const meeting: ZoomMeeting = {
  id: 'meeting', workspaceId: 'workspace', zoomMeetingId: 101, topic: 'Original topic', description: 'Original description',
  meetingType: 'recurring_fixed', startTime: '2099-01-01T12:00:00.000Z', duration: 60, timezone: 'UTC', joinUrl: null,
  password: null, recurrenceType: 'weekly', recurrenceInterval: 2, recurrenceDays: '2,4', waitingRoom: true,
  muteOnEntry: true, continuousChat: false, createdBy: 'user', createdAt: '2026-01-01T00:00:00Z', updatedAt: '2026-01-01T00:00:00Z',
}

function textChange(value: string): React.ChangeEvent<HTMLInputElement> {
  return { target: { value } } as React.ChangeEvent<HTMLInputElement>
}

function editor(onSubmit = vi.fn(), onOpenChange = vi.fn()) {
  const runtime = new HookRuntime((props: { meeting: ZoomMeeting; open: boolean }) => useMeetingForm({ ...props, onSubmit, onOpenChange }))
  runtime.render({ meeting, open: true })
  runtime.rerender()
  return runtime
}

test('refresh keeps dirty fields, adopts clean fields, and preserves recurrence interval on submit', async () => {
  const onSubmit = vi.fn()
  const runtime = editor(onSubmit)
  runtime.rerender().actions.changeTopic(textChange('Unsaved local topic'))
  runtime.render({ meeting: { ...meeting, description: 'Refreshed description', duration: 90 }, open: true })
  expect(runtime.rerender().state).toMatchObject({ topic: 'Unsaved local topic', description: 'Refreshed description', duration: 90, recurrenceInterval: 2 })
  runtime.render({ meeting: { ...meeting, description: 'Latest description', duration: 120 }, open: true })
  expect(runtime.rerender().state).toMatchObject({ topic: 'Unsaved local topic', description: 'Latest description', duration: 120 })
  await runtime.rerender().actions.submit()
  expect(onSubmit).toHaveBeenCalledWith(expect.objectContaining({ topic: 'Unsaved local topic', description: 'Latest description', recurrenceInterval: 2, recurrenceDays: '2,4' }))
  runtime.unmount()
})

test('an incomplete submit reports the missing topic inline and never reaches the provider', async () => {
  const onSubmit = vi.fn()
  const runtime = editor(onSubmit)
  runtime.rerender().actions.changeTopic(textChange('   '))
  expect(runtime.rerender().state).toMatchObject({ canSubmit: true, topicError: undefined })
  await runtime.rerender().actions.submit()
  expect(onSubmit).not.toHaveBeenCalled()
  expect(runtime.rerender().state.topicError).toBe('Enter a topic.')
  runtime.rerender().actions.changeTopic(textChange('Weekly sync'))
  expect(runtime.rerender().state.topicError).toBeUndefined()
  runtime.unmount()
})

test('discard, reopen, and a different meeting reset to the latest authoritative draft', () => {
  const runtime = editor()
  runtime.rerender().actions.changeTopic(textChange('Abandoned topic'))
  const latest = { ...meeting, topic: 'Latest saved topic', description: 'Latest description' }
  runtime.render({ meeting: latest, open: true })
  runtime.rerender().actions.requestClose()
  expect(runtime.rerender().state.discardChangesOpen).toBe(true)
  runtime.rerender().actions.close()
  expect(runtime.rerender().state).toMatchObject({ topic: 'Latest saved topic', description: 'Latest description', discardChangesOpen: false })
  runtime.render({ meeting: latest, open: false })
  runtime.render({ meeting: latest, open: true })
  runtime.rerender().actions.changeTopic(textChange('Another abandoned topic'))
  runtime.render({ meeting: { ...meeting, id: 'other', topic: 'Other meeting' }, open: true })
  expect(runtime.rerender().state.topic).toBe('Other meeting')
  runtime.unmount()
})

test('an unchanged refresh does not create a discard prompt and reverted edits become clean', () => {
  const onOpenChange = vi.fn()
  const runtime = editor(vi.fn(), onOpenChange)
  runtime.rerender().actions.changeTopic(textChange('Temporary topic'))
  runtime.rerender().actions.changeTopic(textChange(meeting.topic))
  runtime.render({ meeting: { ...meeting, description: 'Refreshed description' }, open: true })
  runtime.rerender().actions.requestClose()
  expect(onOpenChange).toHaveBeenCalledWith(false)
  expect(runtime.rerender().state.discardChangesOpen).toBe(false)
  runtime.unmount()
})

test('a late submit cannot close or clear a reopened editor and duplicate submits are guarded', async () => {
  let resolve: () => void = () => undefined
  const onSubmit = vi.fn(() => new Promise<void>((next) => { resolve = next }))
  const onOpenChange = vi.fn()
  const runtime = editor(onSubmit, onOpenChange)
  runtime.rerender().actions.changeTopic(textChange('Submitted topic'))
  const submitting = runtime.rerender().actions.submit()
  await runtime.rerender().actions.submit()
  expect(onSubmit).toHaveBeenCalledOnce()
  runtime.render({ meeting, open: false })
  runtime.render({ meeting, open: true })
  runtime.rerender().actions.changeTopic(textChange('Newer draft'))
  resolve()
  await submitting
  expect(runtime.rerender().state).toMatchObject({ topic: 'Newer draft', isSubmitting: false })
  expect(onOpenChange).not.toHaveBeenCalled()
  runtime.unmount()
})


test('pending meeting submit locks all stale draft actions and reports failures inline', async () => {
  let fail: (cause: Error) => void = () => undefined
  const submit = vi.fn(() => new Promise<void>((_, reject) => { fail = reject }))
  const close = vi.fn()
  const runtime = editor(submit, close)
  runtime.rerender().actions.changeTopic(textChange('Submitted topic A'))
  const actions = runtime.rerender().actions
  const pending = actions.submit()
  actions.changeTopic(textChange('Rejected topic B'))
  actions.changeDescription({ target: { value: 'Rejected description' } } as React.ChangeEvent<HTMLTextAreaElement>)
  actions.changeRecurrenceType('monthly')
  expect(runtime.rerender().state).toMatchObject({ topic: 'Submitted topic A', description: meeting.description, recurrenceType: 'weekly', isSubmitting: true })
  fail(new Error('Offline'))
  await expect(pending).resolves.toBeUndefined()
  expect(runtime.rerender().state).toMatchObject({ topic: 'Submitted topic A', isSubmitting: false, saveError: { description: 'Offline' } })
  expect(close).not.toHaveBeenCalled()
  runtime.unmount()
})

test('changing recurrence clears incompatible old day syntax and validates new days inline', async () => {
  const submit = vi.fn()
  const runtime = editor(submit)
  runtime.rerender().actions.changeRecurrenceType('monthly')
  expect(runtime.rerender().state.recurrenceDays).toBe('')
  runtime.rerender().actions.changeRecurrenceDays(textChange('2,4'))
  await runtime.rerender().actions.submit()
  expect(submit).not.toHaveBeenCalled()
  expect(runtime.rerender().state.saveError).not.toBe(null)
  runtime.unmount()
})

test('ordinary topic edits retain provider monthly rules that have no scalar day representation', async () => {
  const submit = vi.fn()
  const runtime = editor(submit)
  const advanced = { ...meeting, recurrenceType: 'monthly' as const, recurrenceDays: null }
  runtime.render({ meeting: advanced, open: true })
  runtime.rerender().actions.changeTopic(textChange('Rename without changing recurrence'))
  await runtime.rerender().actions.submit()
  expect(submit).toHaveBeenCalledWith(expect.objectContaining({ recurrenceType: 'monthly', recurrenceInterval: 2, recurrenceDays: null }))
  runtime.unmount()
})

test('unverified Zoom provider settings stay locked while topic edits remain reviewable', () => {
  const runtime = editor()
  runtime.render({ meeting: { ...meeting, providerDetailsVerified: false }, open: true })
  runtime.rerender().actions.changeTopic(textChange('Allowed topic edit'))
  runtime.rerender().actions.changeDuration(textChange('120'))
  runtime.rerender().actions.changeRecurrenceType('monthly')
  expect(runtime.rerender().state).toMatchObject({ topic: 'Allowed topic edit', duration: meeting.duration, recurrenceType: meeting.recurrenceType })
  expect(runtime.rerender().meta.requiresProviderRefresh).toBe(true)
  runtime.unmount()
})

test('choosing weekly repeat preselects the start weekday and several days are kept in Zoom order', async () => {
  const submit = vi.fn()
  const runtime = editor(submit)
  runtime.rerender().actions.changeRecurrenceType('none')
  runtime.rerender().actions.changeRecurrenceType('weekly')
  expect(runtime.rerender().state).toMatchObject({ recurrenceDays: '5', recurrenceWeekdays: ['5'] })
  runtime.rerender().actions.changeRecurrenceWeekdays(['5', '2', '2', '9'])
  expect(runtime.rerender().state).toMatchObject({ recurrenceDays: '2,5', recurrenceWeekdays: ['2', '5'] })
  await runtime.rerender().actions.submit()
  expect(submit).toHaveBeenCalledWith(expect.objectContaining({ recurrenceType: 'weekly', recurrenceDays: '2,5' }))
  runtime.unmount()
})

test('clearing every weekday blocks submit with an inline error until one is chosen', async () => {
  const submit = vi.fn()
  const runtime = editor(submit)
  runtime.rerender().actions.changeRecurrenceWeekdays([])
  expect(runtime.rerender().state.recurrenceDaysError).toBeUndefined()
  await runtime.rerender().actions.submit()
  expect(submit).not.toHaveBeenCalled()
  expect(runtime.rerender().state.recurrenceDaysError).toBe('Choose at least one day.')
  runtime.rerender().actions.changeRecurrenceWeekdays(['3'])
  expect(runtime.rerender().state.recurrenceDaysError).toBeUndefined()
  runtime.unmount()
})

function creator(onSubmit = vi.fn()) {
  const runtime = new HookRuntime((props: { open: boolean }) => useMeetingForm({ ...props, onSubmit, onOpenChange: vi.fn() }))
  runtime.render({ open: true })
  runtime.rerender()
  return runtime
}

test('a past start time is caught before anything is sent and clears when the start changes', async () => {
  const onSubmit = vi.fn()
  const runtime = creator(onSubmit)
  runtime.rerender().actions.changeTopic(textChange('Weekly sync'))
  runtime.rerender().actions.setStartTime('2020-01-01T09:00')
  await runtime.rerender().actions.submit()
  expect(onSubmit).not.toHaveBeenCalled()
  expect(runtime.rerender().state).toMatchObject({ startTimeError: 'Choose a future start time.', canSubmit: true, saveError: null })
  runtime.rerender().actions.setStartTime('2099-01-01T09:00')
  expect(runtime.rerender().state.startTimeError).toBeUndefined()
  await runtime.rerender().actions.submit()
  expect(onSubmit).toHaveBeenCalledOnce()
  runtime.unmount()
})

test('a long topic and description are reported under their fields without sending', async () => {
  const onSubmit = vi.fn()
  const runtime = creator(onSubmit)
  runtime.rerender().actions.changeTopic(textChange('t'.repeat(201)))
  runtime.rerender().actions.changeDescription({ target: { value: 'd'.repeat(2001) } } as React.ChangeEvent<HTMLTextAreaElement>)
  runtime.rerender().actions.setStartTime('2099-01-01T09:00')
  await runtime.rerender().actions.submit()
  expect(onSubmit).not.toHaveBeenCalled()
  expect(runtime.rerender().state).toMatchObject({ topicError: 'Use 200 characters or fewer.', descriptionError: 'Use a shorter description.' })
  runtime.unmount()
})

test('a validation rejection from the save lands on its field instead of a save error and keeps the form open', async () => {
  const onSubmit = vi.fn().mockRejectedValue(new ProviderCreateValidationError([{ field: 'startTime', message: 'Choose a future start time.' }]))
  const onOpenChange = vi.fn()
  const runtime = new HookRuntime((props: { open: boolean }) => useMeetingForm({ ...props, onSubmit, onOpenChange }))
  runtime.render({ open: true })
  runtime.rerender().actions.changeTopic(textChange('Weekly sync'))
  runtime.rerender().actions.setStartTime('2099-01-01T09:00')
  await runtime.rerender().actions.submit()
  expect(onSubmit).toHaveBeenCalledOnce()
  expect(runtime.rerender().state).toMatchObject({ startTimeError: 'Choose a future start time.', saveError: null })
  expect(onOpenChange).not.toHaveBeenCalled()
  runtime.unmount()
})
