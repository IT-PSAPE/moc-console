import { useCallback, useEffect, useId, useState } from 'react'
import { useLocation } from 'react-router-dom'
import { DEFAULT_TIMEZONE, type ScheduledEditScope, type ScheduledFrequency, type ScheduledOccurrence, type ScheduledSnapshot } from '@moc/notifications'
import { useWorkspace } from '@/lib/workspace-context'
import { useWorkspaceResource } from '@/hooks/use-workspace-resource'
import { routes } from '@/screens/console-routes'
import { fetchScheduledMessages } from './services/scheduled-message-service'
import { useScheduledMessageHistory } from './use-scheduled-message-history'
import { useScheduledOccurrenceLink } from './use-scheduled-occurrence-link'
import { useScheduledMessageMutation } from './use-scheduled-message-mutation'
import { useScheduledMessageComposer } from './use-scheduled-message-composer'
import { useScheduledOccurrenceEditor } from './use-scheduled-occurrence-editor'
import { useScheduledMessageDrafts } from './use-scheduled-message-drafts'
import { scheduledSendTimezoneLabel } from './scheduled-timezone-label'
import type { ScheduledConfirmation } from './scheduled-confirmation'
import { canSendScheduledOccurrence, createScheduledMessageViewModel } from './scheduled-message-view-model'
import { isEventTimedAttendance } from './scheduled-message-payload'
import { getErrorMessage } from '@moc/utils/get-error-message'

const empty: ScheduledSnapshot = { workspaceTimezone: DEFAULT_TIMEZONE, schedules: [], occurrences: [], memberTypes: [], groups: [], members: [] }
const frequencyItems: { value: Exclude<ScheduledFrequency, 'weekdays'>; label: string }[] = [
    { value: 'once', label: 'Does not repeat' },
    { value: 'daily', label: 'Daily' },
    { value: 'weekly', label: 'Weekly' },
    { value: 'monthly', label: 'Monthly' },
]
const typeItems = [{ value: 'announcement', label: 'Announcement' }, { value: 'attendance', label: 'Attendance' }]
const scopeItems: { value: ScheduledEditScope; label: string }[] = [{ value: 'occurrence', label: 'This message' }, { value: 'future', label: 'This and future messages' }, { value: 'series', label: 'Entire series' }]
const offsetUnitItems = [{ value: 'hours', label: 'Hours' }, { value: 'days', label: 'Days' }]

export function useScheduledMessages() {
    const { currentWorkspaceId, role } = useWorkspace()
    const composeOpen = useLocation().pathname === `/${routes.scheduledMessageNew}`
    const destinationId = useId()
    const messageDrafts = useScheduledMessageDrafts(currentWorkspaceId)
    const { draft } = messageDrafts
    const initializeDraft = messageDrafts.actions.initialize
    const [tab, setTab] = useState<'upcoming' | 'history'>('upcoming')
    const fetcher = useCallback((workspaceId: string) => fetchScheduledMessages(workspaceId), [])
    const resource = useWorkspaceResource({ emptyValue: empty, fetcher, resource: 'scheduled-messages', workspaceId: currentWorkspaceId })
    const history = useScheduledMessageHistory(tab === 'history')
    const loadHistory = history.load
    const { data: snapshot, isInitialLoading, hasData, setData, load: reloadUpcoming } = resource
    const selectedResource = tab === 'history' ? history : resource
    const { isLoading: loading, error: resourceError } = selectedResource
    const [loadedWorkspaceId, setLoadedWorkspaceId] = useState<string | null>(null)
    const [scopeWorkspaceId, setScopeWorkspaceId] = useState(currentWorkspaceId)
    const [error, setError] = useState('')
    const [details, setDetails] = useState<ScheduledOccurrence | null>(null)
    const [confirmation, setConfirmation] = useState<ScheduledConfirmation | null>(null)
    const loadError = resourceError instanceof Error ? resourceError.message : resourceError ? "Couldn't load messages." : ''
    const visibleSnapshot = loadedWorkspaceId === currentWorkspaceId ? snapshot : empty
    const occurrenceLink = useScheduledOccurrenceLink({ occurrences: visibleSnapshot.occurrences, workspaceId: currentWorkspaceId, ready: hasData && loadedWorkspaceId === currentWorkspaceId, enabled: tab === 'upcoming' })
    const selectedData = tab === 'history' ? history.data : visibleSnapshot
    const workspaceTimezone = visibleSnapshot.workspaceTimezone
    const applySnapshot = useCallback((next: ScheduledSnapshot): void => {
        setData(next)
        setLoadedWorkspaceId(currentWorkspaceId)
        if (history.hasData || tab === 'history') void loadHistory()
    }, [currentWorkspaceId, history.hasData, loadHistory, setData, tab])
    const { busy, mutate } = useScheduledMessageMutation({ workspaceId: currentWorkspaceId, timezone: workspaceTimezone, apply: applySnapshot })
    const editor = useScheduledOccurrenceEditor({ workspaceId: currentWorkspaceId, data: selectedData, busy, mutate, setError })
    const { editing, deleting, edit, deleteScope } = editor.state
    const view = createScheduledMessageViewModel(selectedData, draft, editing, occurrenceLink.occurrence ?? details, edit, deleting, frequencyItems, scopeItems, typeItems, offsetUnitItems, visibleSnapshot)
    const eventTimedAttendance = isEventTimedAttendance(draft)
    const sendTimeName = eventTimedAttendance ? 'Event date and time' : 'Send date and time'
    const sendTimeLabel = `${sendTimeName} (${scheduledSendTimezoneLabel(draft.startsOn, workspaceTimezone)})`
    const editSendTimeName = edit.field === 'eventOn' ? 'Event date and time' : 'Send date and time'
    const editSendTimeLabel = `${editSendTimeName} (${scheduledSendTimezoneLabel(edit.value, view.editTimezone)})`
    const composerLoadError = Boolean(resource.error || resource.refreshError)
    const destinationError = draft.groupChatId && !view.selectedDestination ? 'The saved Telegram group or topic is no longer available. Choose another destination.' : undefined
    const canReviewDestination = Boolean(view.selectedDestination) && !composerLoadError && !resource.isFetching
    const composer = useScheduledMessageComposer({ drafts: messageDrafts, composeOpen, workspaceTimezone, snapshot: visibleSnapshot, data: selectedData, destinationItems: view.destinationItems, destination: view.selectedDestination, canReviewDestination, busy, frequencyLabels: frequencyItems, setError, requestConfirmation: setConfirmation })
    const refreshDestinations = useCallback(() => reloadUpcoming(true), [reloadUpcoming])
    useEffect(() => { if (composeOpen) void refreshDestinations() }, [composeOpen, refreshDestinations])
    if (scopeWorkspaceId !== currentWorkspaceId) {
        setScopeWorkspaceId(currentWorkspaceId)
        setLoadedWorkspaceId(null)
        setDetails(null)
        setConfirmation(null)
        setError('')
    }
    if (hasData && currentWorkspaceId && loadedWorkspaceId !== currentWorkspaceId) setLoadedWorkspaceId(currentWorkspaceId)

    useEffect(() => {
        if (hasData && currentWorkspaceId) initializeDraft(snapshot.workspaceTimezone)
    }, [currentWorkspaceId, hasData, initializeDraft, snapshot.workspaceTimezone])

    const reload = useCallback(async () => {
        if (busy) return
        if (tab === 'history') await loadHistory()
        else await reloadUpcoming(true)
    }, [busy, loadHistory, reloadUpcoming, tab])

    function startMessage(): void {
        setError('')
    }

    function changeTab(value: string): void { if (value === 'upcoming' || value === 'history') setTab(value) }

    function viewHistory(id: string): void {
        const occurrence = visibleSnapshot.occurrences.find(item => item.id === id) ?? history.data.occurrences.find(item => item.id === id)
        if (occurrence) setDetails(occurrence)
    }

    function changeDetailsOpen(open: boolean): void {
        if (open) return
        setDetails(null)
        occurrenceLink.close()
    }

    function requestSend(id: string): void {
        const occurrence = selectedData.occurrences.find(item => item.id === id)
        if (!occurrence || !canSendScheduledOccurrence(occurrence)) return
        setError('')
        setConfirmation({ op: 'occurrence.send', title: 'Send this message now?', label: 'Send now', data: { id, revision: occurrence.revision }, description: 'This queues the scheduled message for Telegram delivery.' })
    }

    function requestResend(id: string): void {
        const occurrence = selectedData.occurrences.find(item => item.id === id)
        if (!occurrence || occurrence.state !== 'sent' || occurrence.legacy_closed) return
        setError('')
        setConfirmation({ op: 'occurrence.resend', title: 'Resend this message?', label: 'Resend', data: { id, revision: occurrence.revision }, description: 'This posts a new Telegram message using the saved content and responses. Discussion remains with the existing message.' })
    }

    function duplicateMessage(id: string): void {
        const occurrence = selectedData.occurrences.find(item => item.id === id)
        if (occurrence && occurrence.post_role === 'primary') composer.actions.duplicateOccurrence(occurrence)
    }

    function changeConfirmationOpen(open: boolean): void { if (!open && !busy) setConfirmation(null) }

    async function confirm(): Promise<void> {
        if (!confirmation) return
        const { op } = confirmation
        if (op === 'draft.replace') {
            if (confirmation.draft) composer.actions.openDraft(confirmation.draft)
            setConfirmation(null)
            return
        }
        if (op === 'schedule.create') {
            try { messageDrafts.actions.persist() }
            catch (reason) { setConfirmation(null); setError(getErrorMessage(reason, "Couldn't preserve this send attempt")); return }
        }
        if (!await mutate(op, confirmation.data)) return
        setConfirmation(null)
        if (op === 'schedule.create') {
            setTab('upcoming')
            composer.actions.finishCreate()
        }
    }

    async function syncCommands(): Promise<void> { await mutate('commands.sync', {}) }

    return {
        state: {
            tab,
            snapshot: visibleSnapshot,
            draft,
            editing: loadedWorkspaceId === currentWorkspaceId ? editing : null,
            deleting: loadedWorkspaceId === currentWorkspaceId ? deleting : null,
            details: loadedWorkspaceId === currentWorkspaceId ? view.details : null,
            edit,
            deleteScope,
            confirmation: loadedWorkspaceId === currentWorkspaceId ? confirmation : null,
            draftGuardOpen: composer.guard.state.isBlocked,
            error,
            loadError,
            loading,
            isInitialLoading: !loadError && (isInitialLoading || loadedWorkspaceId !== currentWorkspaceId || !messageDrafts.isInitialized),
            busy,
            historyLoadingMore: history.isLoadingMore,
            historyPageError: tab === 'history' && history.pageError ? (history.pageError instanceof Error ? history.pageError.message : "Couldn't load older messages") : '',
        },
        actions: {
            reload,
            refreshDestinations,
            setTab: changeTab,
            startMessage,
            ...composer.actions,
            loadMoreHistory: history.loadMore,
            selectOccurrence: editor.actions.selectOccurrence,
            rescheduleOccurrence: editor.actions.rescheduleOccurrence,
            viewHistory,
            changeDetailsOpen,
            changeEditField: editor.actions.changeEditField,
            changeEditValue: editor.actions.changeEditValue,
            changeEditBody: editor.actions.changeEditBody,
            setEditTimestamp: editor.actions.setEditTimestamp,
            setEditGroup: editor.groupEditor.change,
            addEditGroup: editor.groupEditor.add,
            enableEditGroups: editor.groupEditor.enable,
            clearEditGroups: editor.groupEditor.clear,
            removeEditGroup: editor.groupEditor.remove,
            changeScope: editor.actions.changeScope,
            applyEdit: editor.actions.applyEdit,
            requestSend,
            requestResend,
            duplicateMessage,
            requestDelete: editor.actions.requestDelete,
            changeDeleteScope: editor.actions.changeDeleteScope,
            changeDeleteOpen: editor.actions.changeDeleteOpen,
            deleteOccurrence: editor.actions.deleteOccurrence,
            changeEditorOpen: editor.actions.changeEditorOpen,
            changeConfirmationOpen,
            confirm,
            syncCommands,
            keepDraftAndLeave: composer.guard.actions.saveAndContinue,
            discardDraftAndLeave: composer.guard.actions.discardAndContinue,
            stayOnDraft: composer.guard.actions.cancel,
            changeScheduleGroup: composer.groupEditor.change,
            addScheduleGroup: composer.groupEditor.add,
            enableScheduleGroups: composer.groupEditor.enable,
            removeScheduleGroup: composer.groupEditor.remove,
            clearScheduleGroups: composer.groupEditor.clear,
        },
        meta: {
            occurrences: view.occurrences,
            occurrenceLoading: selectedResource.isInitialLoading,
            hasMoreHistory: tab === 'history' && history.hasMore,
            destinationItems: view.destinationItems,
            canManageTelegram: role?.can_manage_roles === true,
            destinationValue: view.selectedDestination?.value ?? '',
            destinationId,
            destinationError,
            composerLoadError,
            canReviewDestination,
            frequencyItems,
            typeItems,
            offsetUnitItems,
            scopeItems,
            editFieldItems: view.editFieldItems,
            workspaceTimezone,
            sendTimeLabel,
            sendTimeName,
            eventTimedAttendance,
            editSendTimeLabel,
            editSendTimeName,
            creationPreviewError: view.creationPreviewError,
            followUpError: view.followUpError,
            primaryPreview: view.primaryPreview,
            followUpPreview: view.followUpPreview,
            editPreview: view.editPreview,
            editGroups: view.editGroups,
            deletingLabel: view.deletingLabel,
            editingLabel: view.editingLabel,
            isAttendance: view.isAttendance,
            isRecurring: view.isRecurring,
            members: view.members,
            selectedAttendeeCount: view.selectedAttendeeCount,
            hasMatchingMembers: view.hasMatchingMembers,
            showScope: view.showScope,
            showDeleteScope: view.showDeleteScope,
        },
    }
}
