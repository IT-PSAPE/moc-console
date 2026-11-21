import { useCallback, type ChangeEvent } from 'react'
import { useWorkspace } from '@/lib/workspace-context'
import { DEFAULT_AUTO_ARCHIVE_COMPLETED_REQUESTS_DAYS, DEFAULT_AUTO_ARCHIVE_RETURNED_BOOKINGS_DAYS, fetchNotificationSettings, updateAutoArchiveDays } from '@/data/notification-settings'
import type { NotificationSettings } from '@/data/notification-settings'
import { useWorkspaceResource } from '@/hooks/use-workspace-resource'
import { useSettingsResourceLoading } from './settings-loading-context'
import { useSettingsAutosave } from './use-settings-autosave'

type ArchiveFields = { requestDaysInput: string; bookingDaysInput: string }
function isPositiveInteger(value: string): boolean {
  const days = Number(value)
  return Number.isInteger(days) && days > 0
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
  const { state: autosave, actions } = useSettingsAutosave<ArchiveFields>({ scope: currentWorkspaceId ?? '', saved: { requestDaysInput: String(savedRequestDays), bookingDaysInput: String(savedBookingDays) }, persist, onSaved, invalidate: resource.invalidate, isValid: isPositiveInteger })
  const { requestDaysInput, bookingDaysInput } = autosave.values

  function changeRequestDays(event: ChangeEvent<HTMLInputElement>): void { actions.setField('requestDaysInput', event.target.value) }
  function changeBookingDays(event: ChangeEvent<HTMLInputElement>): void { actions.setField('bookingDaysInput', event.target.value) }
  function saveRequestDays(): Promise<void> { return actions.saveField('requestDaysInput') }
  function saveBookingDays(): Promise<void> { return actions.saveField('bookingDaysInput') }
  const retryLoad = useCallback(() => loadResource(true), [loadResource])
  return { state: { requestDaysInput, bookingDaysInput, saveError: autosave.saveError, isSaving: autosave.isSaving, isLoading: resource.isLoading, loadError: resource.error }, actions: { changeRequestDays, changeBookingDays, saveRequestDays, saveBookingDays, retrySave: actions.retrySave, retryLoad } }
}
