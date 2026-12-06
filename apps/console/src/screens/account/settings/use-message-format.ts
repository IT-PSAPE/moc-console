import { useCallback, useMemo } from 'react'
import { useWorkspace } from '@/lib/workspace-context'
import { DEFAULT_DATE_FORMAT, DEFAULT_TIMEZONE, type DateFormatPreset, DATE_FORMAT_OPTIONS, formatInstant } from '@moc/notifications'
import { fetchNotificationSettings, updateMessageFormat } from '@/data/notification-settings'
import type { NotificationSettings } from '@/data/notification-settings'
import { useWorkspaceResource } from '@/hooks/use-workspace-resource'
import { useSettingsResourceLoading } from './settings-loading-context'
import { useSettingsAutosave } from './use-settings-autosave'
import { useSaveStatus } from '@/hooks/use-save-status'

type FormatFields = { timezone: string; dateFormat: DateFormatPreset }
const COMMON_TIMEZONES = ['Africa/Harare', 'Africa/Johannesburg', 'Africa/Lagos', 'Africa/Nairobi', 'Europe/London', 'Europe/Berlin', 'America/New_York', 'America/Chicago', 'America/Denver', 'America/Los_Angeles', 'Asia/Dubai', 'Asia/Shanghai', 'Asia/Tokyo', 'Australia/Sydney', 'UTC']
const EXAMPLE_INSTANT = '2026-05-21T17:00:00Z'

export function useMessageFormat() {
  const { currentWorkspaceId } = useWorkspace()
  const resource = useWorkspaceResource<NotificationSettings | null>({ emptyValue: null, fetcher: fetchNotificationSettings, resource: 'notification-settings', workspaceId: currentWorkspaceId })
  const loadResource = resource.load
  const updateResource = resource.updateData
  useSettingsResourceLoading('date-time-settings', resource.isInitialLoading)
  const persist = useCallback(async (patch: Partial<FormatFields>): Promise<Partial<FormatFields>> => {
    if (!currentWorkspaceId) throw new Error('Select a workspace')
    const settings = await updateMessageFormat(currentWorkspaceId, patch)
    return {
      ...(patch.timezone !== undefined ? { timezone: settings.timezone } : {}),
      ...(patch.dateFormat !== undefined ? { dateFormat: settings.dateFormat } : {}),
    }
  }, [currentWorkspaceId])
  const onSaved = useCallback((patch: Partial<FormatFields>): void => {
    updateResource(current => current ? { ...current, ...patch } : current)
  }, [updateResource])
  const { state: autosave, actions } = useSettingsAutosave<FormatFields>({ scope: currentWorkspaceId ?? '', saved: { timezone: resource.data?.timezone ?? DEFAULT_TIMEZONE, dateFormat: resource.data?.dateFormat ?? DEFAULT_DATE_FORMAT }, persist, onSaved, invalidate: resource.invalidate })
  const { setField, saveField } = actions
  const { timezone, dateFormat } = autosave.values
  const saveStatus = useSaveStatus(autosave.isSaving, autosave.saveError !== null)
  const changeTimezone = useCallback((next: string | null): void => {
    if (next !== null && setField('timezone', next)) void saveField('timezone')
  }, [saveField, setField])
  const changeDateFormat = useCallback((next: DateFormatPreset | null): void => {
    if (next !== null && setField('dateFormat', next)) void saveField('dateFormat')
  }, [saveField, setField])
  const retryLoad = useCallback(() => loadResource(true), [loadResource])
  const timezoneItems = useMemo(() => (COMMON_TIMEZONES.includes(timezone) ? COMMON_TIMEZONES : [timezone, ...COMMON_TIMEZONES]).map(value => ({ label: value, value })), [timezone])
  const dateFormatItems = useMemo(() => DATE_FORMAT_OPTIONS.map(option => ({ label: formatInstant(EXAMPLE_INSTANT, timezone, option.value), value: option.value })), [timezone])
  return { state: { timezone, dateFormat, saveStatus, isLoading: resource.isLoading, loadError: resource.error, timezoneItems, dateFormatItems }, actions: { changeTimezone, changeDateFormat, retrySave: actions.retrySave, retryLoad } }
}
