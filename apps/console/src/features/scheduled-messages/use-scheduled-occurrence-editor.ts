import { useEffect, useState, type ChangeEvent } from 'react'
import { validateScheduledAttendanceGroups, validateScheduledBody, type ScheduledAttendanceGroup, type ScheduledEditScope, type ScheduledOccurrence, type ScheduledSnapshot } from '@moc/notifications'
import { scheduledRescheduleField, scheduledTimestamp } from './scheduled-timestamps'
import { useScheduledAttendanceGroupEditor } from './use-scheduled-attendance-group-editor'
import { editValueForOccurrence, type ScheduledMessageEditField } from './scheduled-message-view-model'
import { getErrorMessage } from '@moc/utils/get-error-message'

type EditDraft = { id: string; revision: number; field: ScheduledMessageEditField; value: string; scope: ScheduledEditScope }
type EditorOptions = {
    workspaceId: string | null
    data: ScheduledSnapshot
    busy: boolean
    mutate: (op: string, data: unknown) => Promise<boolean>
    setError: (message: string) => void
}

const editFields = ['body', 'attendanceGroups', 'sendOn', 'eventOn', 'followUpMinutes']

function isScope(value: string): value is ScheduledEditScope {
    return value === 'occurrence' || value === 'future' || value === 'series'
}

function parseEditGroups(value: string): ScheduledAttendanceGroup[] {
    try { return JSON.parse(value) as ScheduledAttendanceGroup[] }
    catch { return [] }
}

/** Edit and delete dialogs for one occurrence; each applies directly, with no second confirmation. */
export function useScheduledOccurrenceEditor({ workspaceId, data, busy, mutate, setError }: EditorOptions) {
    const [editing, setEditing] = useState<ScheduledOccurrence | null>(null)
    const [deleting, setDeleting] = useState<ScheduledOccurrence | null>(null)
    const [deleteScope, setDeleteScope] = useState<ScheduledEditScope>('occurrence')
    const [edit, setEdit] = useState<EditDraft>({ id: '', revision: 0, field: 'body', value: '', scope: 'occurrence' })
    const groupEditor = useScheduledAttendanceGroupEditor(parseEditGroups(edit.value), setEditGroups)

    useEffect(() => {
        setEditing(null)
        setDeleting(null)
    }, [workspaceId])

    function setEditGroups(groups: ScheduledAttendanceGroup[]): void {
        setEdit(current => ({ ...current, value: JSON.stringify(groups) }))
    }

    function openOccurrence(id: string, initialField: 'body' | 'reschedule'): void {
        const occurrence = data.occurrences.find(item => item.id === id)
        if (!occurrence || occurrence.legacy_closed || !['scheduled', 'sent'].includes(occurrence.state)) return
        const field = initialField === 'reschedule' ? scheduledRescheduleField(occurrence, data) : initialField
        if (!field) return
        setError('')
        setEditing(occurrence)
        setEdit({ id: occurrence.id, revision: occurrence.revision, field, value: editValueForOccurrence(field, occurrence, data), scope: 'occurrence' })
    }

    function selectOccurrence(id: string): void { openOccurrence(id, 'body') }
    function rescheduleOccurrence(id: string): void { openOccurrence(id, 'reschedule') }

    function changeEditField(field: string): void {
        if (!editing || !editFields.includes(field)) return
        const value = editValueForOccurrence(field as ScheduledMessageEditField, editing, data)
        setEdit(current => ({ ...current, field: field as ScheduledMessageEditField, value, scope: 'occurrence' }))
    }

    function changeEditValue(event: ChangeEvent<HTMLInputElement | HTMLTextAreaElement>): void { setEdit(current => ({ ...current, value: event.target.value })) }
    function changeEditBody(body: string): void { setEdit(current => ({ ...current, value: body })) }
    function setEditTimestamp(value: string): void { setEdit(current => ({ ...current, value })) }
    function changeScope(value: string): void { if (isScope(value)) setEdit(current => ({ ...current, scope: value })) }
    function changeEditorOpen(open: boolean): void { if (!open && !busy) setEditing(null) }

    async function applyEdit(): Promise<void> {
        if (!editing || busy) return
        setError('')
        let value: string = edit.value
        try {
            if (edit.field === 'body') validateScheduledBody(editing.message_type, edit.value)
            if (edit.field === 'attendanceGroups') value = JSON.stringify(validateScheduledAttendanceGroups(editing.message_type, parseEditGroups(edit.value)))
            if (edit.field === 'sendOn' || edit.field === 'eventOn') value = scheduledTimestamp(edit.value, data.schedules.find(item => item.id === editing.schedule_id)?.timezone ?? data.workspaceTimezone)
            if (edit.field === 'followUpMinutes') {
                const minutes = Number(edit.value)
                if (!Number.isInteger(minutes) || minutes < 1 || minutes > 525600) throw new Error('Follow-up delay must be 1 to 525600 minutes')
                value = String(minutes)
            }
        } catch (reason) {
            setError(getErrorMessage(reason, 'Check the message details'))
            return
        }
        if (await mutate('occurrence.edit', { id: edit.id, revision: edit.revision, field: edit.field, value, scope: edit.scope })) setEditing(null)
    }

    function requestDelete(id: string): void {
        const occurrence = data.occurrences.find(item => item.id === id)
        if (!occurrence || occurrence.state === 'sending' || busy) return
        setError('')
        setDeleteScope('occurrence')
        setDeleting(occurrence)
    }

    function changeDeleteScope(value: string): void { if (isScope(value)) setDeleteScope(value) }
    function changeDeleteOpen(open: boolean): void { if (!open && !busy) setDeleting(null) }

    async function deleteOccurrence(): Promise<void> {
        if (!deleting || busy) return
        if (await mutate('occurrence.delete', { id: deleting.id, revision: deleting.revision, scope: deleteScope })) setDeleting(null)
    }

    return {
        state: { editing, deleting, edit, deleteScope },
        actions: { selectOccurrence, rescheduleOccurrence, changeEditField, changeEditValue, changeEditBody, setEditTimestamp, changeScope, changeEditorOpen, applyEdit, requestDelete, changeDeleteScope, changeDeleteOpen, deleteOccurrence },
        groupEditor,
    }
}
