import { useCallback, type ChangeEvent } from 'react'
import { useWorkspace } from '@/lib/workspace-context'
import { DEFAULT_AUTO_ARCHIVE_COMPLETED_REQUESTS_DAYS, DEFAULT_AUTO_ARCHIVE_RETURNED_BOOKINGS_DAYS, fetchNotificationSettings, updateAutoArchiveDays } from '@/data/notification-settings'
import type { NotificationSettings } from '@/data/notification-settings'
import { useWorkspaceResource } from '@/hooks/use-workspace-resource'
import { useSettingsResourceLoading } from './settings-loading-context'
import { useSettingsAutosave } from './use-settings-autosave'
import { useSaveStatus } from '@/hooks/use-save-status'

type ArchiveFields = { requestDaysInput: string; bookingDaysInput: string }
const INVALID_DAYS_MESSAGE = 'Enter a whole number of days, 1 or more.'
function validateDays(_key: keyof ArchiveFields, value: string): string | null {
  const days = Number(value)
  return value.trim() !== '' && Number.isInteger(days) && days > 0 ? null : INVALID_DAYS_MESSAGE
}

export function useArchiveAutomations() {
  const { currentWorkspaceId } = useWorkspace()
  const resource = useWorkspaceResource<NotificationSettings | null>({ emptyValue: null, fetcher: fetchNotificationSettings, resource: 'notification-settings', workspaceId: currentWorkspaceId })
  const savedRequestDays = resource.data?.autoArchiveCompletedRequestsDays ?? DEFAULT_AUTO_ARCHIVE_COMPLETED_REQUESTS_DAYS
  const savedBookingDays = resource.data?.autoArchiveReturnedBookingsDays ?? DEFAULT_AUTO_ARCHIVE_RETURNED_BOOKINGS_DAYS
  const updateResource = resource.updateData
  const loadResource = resource.load
  useSettingsResourceLoading('archive-settings', resource.isInitialLoading)

  const persist = useCallback(async (patch: Partial<ArchiveFields>): Promise<Partial<ArchiveFields>> => {
    if (!currentWorkspaceId) throw new Error('Select a workspace')
    const settings = await updateAutoArchiveDays(currentWorkspaceId, {
      ...(patch.requestDaysInput !== undefined ? { completedRequestsDays: Number(patch.requestDaysInput) } : {}),
      ...(patch.bookingDaysInput !== undefined ? { returnedBookingsDays: Number(patch.bookingDaysInput) } : {}),
    })
    return {
      ...(patch.requestDaysInput !== undefined ? { requestDaysInput: String(settings.autoArchiveCompletedRequestsDays) } : {}),
      ...(patch.bookingDaysInput !== undefined ? { bookingDaysInput: String(settings.autoArchiveReturnedBookingsDays) } : {}),
    }
  }, [currentWorkspaceId])
  const onSaved = useCallback((patch: Partial<ArchiveFields>): void => {
    updateResource(current => current ? { ...current,
      ...(patch.requestDaysInput !== undefined ? { autoArchiveCompletedRequestsDays: Number(patch.requestDaysInput) } : {}),
      ...(patch.bookingDaysInput !== undefined ? { autoArchiveReturnedBookingsDays: Number(patch.bookingDaysInput) } : {}),
    } : current)
  }, [updateResource])
  const { state: autosave, actions } = useSettingsAutosave<ArchiveFields>({ scope: currentWorkspaceId ?? '', saved: { requestDaysInput: String(savedRequestDays), bookingDaysInput: String(savedBookingDays) }, persist, onSaved, invalidate: resource.invalidate, validate: validateDays })
  const { requestDaysInput, bookingDaysInput } = autosave.values
  const saveStatus = useSaveStatus(autosave.isSaving, autosave.saveError !== null)

  function changeRequestDays(event: ChangeEvent<HTMLInputElement>): void { actions.setField('requestDaysInput', event.target.value) }
  function changeBookingDays(event: ChangeEvent<HTMLInputElement>): void { actions.setField('bookingDaysInput', event.target.value) }
  function saveRequestDays(): Promise<void> { return actions.saveField('requestDaysInput') }
  function saveBookingDays(): Promise<void> { return actions.saveField('bookingDaysInput') }
  const retryLoad = useCallback(() => loadResource(true), [loadResource])
  return { state: { requestDaysInput, bookingDaysInput, requestDaysError: autosave.fieldErrors.requestDaysInput ?? null, bookingDaysError: autosave.fieldErrors.bookingDaysInput ?? null, saveStatus, isLoading: resource.isLoading, loadError: resource.error }, actions: { changeRequestDays, changeBookingDays, saveRequestDays, saveBookingDays, retrySave: actions.retrySave, retryLoad } }
}
