import * as React from 'react'
import { beforeEach, expect, test, vi } from 'vitest'
import { HookRuntime, createMockReactModule } from '../../../broadcast/src/features/test-hook-runtime'
import { deferred, settle } from '../../../../helpers/async'
import type { NotificationSettings } from '../../../../../apps/console/src/data/notification-settings'
import type { AutoArchiveDaysUpdate, MessageFormatUpdate } from '../../../../../packages/sdk/src/notification-settings'

let workspaceId = 'one'
const toast = vi.fn()
const updateArchive = vi.fn<(id: string, updates: AutoArchiveDaysUpdate) => Promise<NotificationSettings>>()
const updateFormat = vi.fn<(id: string, updates: MessageFormatUpdate) => Promise<NotificationSettings>>()
const load = vi.fn()
const initial: NotificationSettings = { workspaceId: 'one', autoArchiveCompletedRequestsDays: 7, autoArchiveReturnedBookingsDays: 7, timezone: 'UTC', dateFormat: 'day-month-time' }
let saved = { ...initial }
const updateData = vi.fn((updater: (current: NotificationSettings) => NotificationSettings): void => { saved = updater(saved) })
vi.doMock('react', () => ({ ...React, ...createMockReactModule() }))
vi.doMock('@moc/ui/components/feedback/feedback-provider', () => ({ useFeedback: () => ({ toast }) }))
vi.doMock('../../../../../apps/console/src/lib/workspace-context', () => ({ useWorkspace: () => ({ currentWorkspaceId: workspaceId }) }))
vi.doMock('../../../../../apps/console/src/screens/account/settings/settings-loading-context', () => ({ useSettingsResourceLoading: vi.fn() }))
vi.doMock('../../../../../apps/console/src/hooks/use-workspace-resource', () => ({ useWorkspaceResource: () => ({ data: saved, isLoading: false, isInitialLoading: false, error: null, load, updateData }) }))
vi.doMock('../../../../../apps/console/src/data/notification-settings', () => ({ DEFAULT_AUTO_ARCHIVE_COMPLETED_REQUESTS_DAYS: 7, DEFAULT_AUTO_ARCHIVE_RETURNED_BOOKINGS_DAYS: 7, fetchNotificationSettings: vi.fn(), updateAutoArchiveDays: updateArchive, updateMessageFormat: updateFormat }))
const { useArchiveAutomations } = await import('../../../../../apps/console/src/screens/account/settings/use-archive-automations')
const { useMessageFormat } = await import('../../../../../apps/console/src/screens/account/settings/use-message-format')
function input(value: string): React.ChangeEvent<HTMLInputElement> { return { target: { value } } as React.ChangeEvent<HTMLInputElement> }
beforeEach(() => { vi.resetAllMocks(); workspaceId = 'one'; saved = { ...initial } })

test('leaving untouched archive fields does not overwrite authority', async () => {
  const runtime = new HookRuntime(useArchiveAutomations)
  const { actions } = runtime.render(undefined)
  saved = { ...initial, autoArchiveCompletedRequestsDays: 30, autoArchiveReturnedBookingsDays: 31 }
  await actions.saveRequestDays()
  await actions.saveBookingDays()
  expect(updateArchive).not.toHaveBeenCalled()
  expect(runtime.rerender().state).toMatchObject({ requestDaysInput: '30', bookingDaysInput: '31', saveStatus: 'idle' })
  runtime.unmount()
})

test('archive blur saves the latest valid draft and keeps invalid input with an inline error', async () => {
  updateArchive.mockResolvedValueOnce({ ...initial, autoArchiveCompletedRequestsDays: 20 })
  const runtime = new HookRuntime(useArchiveAutomations)
  const { actions } = runtime.render(undefined)
  actions.changeRequestDays(input('20'))
  await actions.saveRequestDays()
  actions.changeRequestDays(input('0'))
  await actions.saveRequestDays()
  expect(updateArchive.mock.calls.map(call => call[1])).toEqual([{ completedRequestsDays: 20 }])
  expect(runtime.rerender().state).toMatchObject({ requestDaysInput: '0', requestDaysError: 'Enter a whole number of days, 1 or more.', bookingDaysError: null })
  runtime.rerender().actions.changeRequestDays(input('15'))
  expect(runtime.rerender().state).toMatchObject({ requestDaysInput: '15', requestDaysError: null })
  runtime.unmount()
})

test.each(['', '2.5', 'abc'])('archive rejects %j without calling the API', async (value) => {
  const runtime = new HookRuntime(useArchiveAutomations)
  runtime.render(undefined).actions.changeBookingDays(input(value))
  await runtime.rerender().actions.saveBookingDays()
  expect(updateArchive).not.toHaveBeenCalled()
  expect(runtime.rerender().state.bookingDaysError).not.toBeNull()
  runtime.unmount()
})

test('reselecting the displayed message format or timezone does not overwrite authority', async () => {
  const runtime = new HookRuntime(useMessageFormat)
  const { actions } = runtime.render(undefined)
  saved = { ...initial, timezone: 'Africa/Harare', dateFormat: 'weekday-24h' }
  actions.changeTimezone(initial.timezone)
  actions.changeDateFormat(initial.dateFormat)
  await settle()
  expect(updateFormat).not.toHaveBeenCalled()
  expect(runtime.rerender().state).toMatchObject({ timezone: 'Africa/Harare', dateFormat: 'weekday-24h', saveStatus: 'idle' })
  runtime.unmount()
})

test.each([['request', 'booking'], ['booking', 'request']] as const)('ordered %s then %s autosaves preserve both fields', async (first, second) => {
  const pending = deferred<NotificationSettings>()
  updateArchive.mockReturnValueOnce(pending.promise).mockResolvedValueOnce({ ...initial, autoArchiveCompletedRequestsDays: 10, autoArchiveReturnedBookingsDays: 20 })
  const runtime = new HookRuntime(useArchiveAutomations)
  runtime.render(undefined)
  function change(field: 'request' | 'booking'): Promise<void> {
    if (field === 'request') { runtime.rerender().actions.changeRequestDays(input('10')); return runtime.rerender().actions.saveRequestDays() }
    runtime.rerender().actions.changeBookingDays(input('20')); return runtime.rerender().actions.saveBookingDays()
  }
  const firstSave = change(first)
  await settle()
  const secondSave = change(second)
  await settle()
  expect(updateArchive).toHaveBeenCalledTimes(1)
  pending.resolve({ ...initial, ...(first === 'request' ? { autoArchiveCompletedRequestsDays: 10 } : { autoArchiveReturnedBookingsDays: 20 }) })
  await firstSave; await secondSave
  expect(updateArchive.mock.calls.map(call => call[1])).toEqual(first === 'request' ? [{ completedRequestsDays: 10 }, { returnedBookingsDays: 20 }] : [{ returnedBookingsDays: 20 }, { completedRequestsDays: 10 }])
  expect(saved).toMatchObject({ autoArchiveCompletedRequestsDays: 10, autoArchiveReturnedBookingsDays: 20 })
  expect(runtime.rerender().state).toMatchObject({ requestDaysInput: '10', bookingDaysInput: '20', saveStatus: expect.not.stringMatching(/^(error|saving)$/) })
  runtime.unmount()
})

test('a failed field keeps its draft while a sibling saves, and retry saves newer typing', async () => {
  updateArchive.mockRejectedValueOnce(new Error('Offline')).mockResolvedValueOnce({ ...initial, autoArchiveReturnedBookingsDays: 20 }).mockResolvedValueOnce({ ...initial, autoArchiveCompletedRequestsDays: 12, autoArchiveReturnedBookingsDays: 20 })
  const runtime = new HookRuntime(useArchiveAutomations); runtime.render(undefined)
  runtime.rerender().actions.changeRequestDays(input('10')); await runtime.rerender().actions.saveRequestDays()
  runtime.rerender().actions.changeBookingDays(input('20')); await runtime.rerender().actions.saveBookingDays()
  expect(runtime.rerender().state).toMatchObject({ requestDaysInput: '10', bookingDaysInput: '20', saveStatus: 'error' })
  runtime.rerender().actions.changeRequestDays(input('12')); await runtime.rerender().actions.retrySave()
  expect(updateArchive.mock.calls[2][1]).toEqual({ completedRequestsDays: 12 })
  expect(runtime.rerender().state.saveStatus).not.toBe('error')
  runtime.unmount()
})

test('an in-flight success keeps a newer unsaved draft, including reverting to the original value', async () => {
  const pending = deferred<NotificationSettings>(); updateArchive.mockReturnValueOnce(pending.promise).mockResolvedValueOnce(initial)
  const runtime = new HookRuntime(useArchiveAutomations); runtime.render(undefined)
  runtime.rerender().actions.changeRequestDays(input('10')); const saving = runtime.rerender().actions.saveRequestDays(); await settle()
  runtime.rerender().actions.changeRequestDays(input('7')); const reverting = runtime.rerender().actions.saveRequestDays()
  pending.resolve({ ...initial, autoArchiveCompletedRequestsDays: 10 }); await saving; await reverting
  expect(saved.autoArchiveCompletedRequestsDays).toBe(7)
  expect(runtime.rerender().state.requestDaysInput).toBe('7')
  runtime.unmount()
})

test.each([['timezone', 'format'], ['format', 'timezone']] as const)('message %s then %s changes patch only their own fields', async (first) => {
  const pending = deferred<NotificationSettings>(); updateFormat.mockReturnValueOnce(pending.promise).mockResolvedValueOnce({ ...initial, timezone: 'Africa/Harare', dateFormat: 'weekday-24h' })
  const runtime = new HookRuntime(useMessageFormat); runtime.render(undefined)
  if (first === 'timezone') { runtime.rerender().actions.changeTimezone('Africa/Harare'); runtime.rerender().actions.changeDateFormat('weekday-24h') }
  else { runtime.rerender().actions.changeDateFormat('weekday-24h'); runtime.rerender().actions.changeTimezone('Africa/Harare') }
  await settle(); expect(updateFormat).toHaveBeenCalledTimes(1)
  pending.resolve({ ...initial, ...(first === 'timezone' ? { timezone: 'Africa/Harare' } : { dateFormat: 'weekday-24h' }) }); await settle()
  expect(updateFormat.mock.calls.map(call => call[1])).toEqual(first === 'timezone' ? [{ timezone: 'Africa/Harare' }, { dateFormat: 'weekday-24h' }] : [{ dateFormat: 'weekday-24h' }, { timezone: 'Africa/Harare' }])
  expect(saved).toMatchObject({ timezone: 'Africa/Harare', dateFormat: 'weekday-24h' })
  runtime.unmount()
})

test.each(['switch', 'unmount'])('late saves after %s cannot publish or clear a new draft', async (action) => {
  const pending = deferred<NotificationSettings>(); updateArchive.mockReturnValueOnce(pending.promise)
  const runtime = new HookRuntime(useArchiveAutomations); runtime.render(undefined)
  runtime.rerender().actions.changeRequestDays(input('10')); const saving = runtime.rerender().actions.saveRequestDays(); await settle()
  if (action === 'unmount') runtime.unmount()
  else { workspaceId = 'two'; runtime.rerender(); runtime.rerender().actions.changeRequestDays(input('30')) }
  pending.resolve({ ...initial, autoArchiveCompletedRequestsDays: 10 }); await saving
  expect(updateData).not.toHaveBeenCalled()
  if (action === 'switch') { expect(runtime.rerender().state.requestDaysInput).toBe('30'); runtime.unmount() }
})

test('an acknowledged save never clears newly typed text that has not blurred yet', async () => {
  const pending = deferred<NotificationSettings>(); updateArchive.mockReturnValueOnce(pending.promise).mockResolvedValueOnce({ ...initial, autoArchiveCompletedRequestsDays: 12 })
  const runtime = new HookRuntime(useArchiveAutomations); runtime.render(undefined)
  runtime.rerender().actions.changeRequestDays(input('10')); const saving = runtime.rerender().actions.saveRequestDays(); await settle()
  runtime.rerender().actions.changeRequestDays(input('12'))
  pending.resolve({ ...initial, autoArchiveCompletedRequestsDays: 10 }); await saving
  expect(runtime.rerender().state.requestDaysInput).toBe('12')
  expect(saved.autoArchiveCompletedRequestsDays).toBe(10)
  await runtime.rerender().actions.saveRequestDays()
  expect(saved.autoArchiveCompletedRequestsDays).toBe(12)
  runtime.unmount()
})
