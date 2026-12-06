import { useFeedback } from '@moc/ui/components/feedback/feedback-provider'
import { archiveRequest, deleteRequest, unarchiveRequest, updateRequestStatus } from '@/data/mutate-requests'
import { fetchRequestById } from '@/data/fetch-requests'
import { MocApiError } from '@moc/sdk/error'
import type { Request } from '@moc/types/requests'
import { useCallback } from 'react'
import { useSaveFeedback } from '@/hooks/use-save-feedback'
import { useNavigate } from 'react-router-dom'
import { useRequestStore } from './use-request-store'
import { useRequests } from './request-provider'
import { getErrorMessage } from '@moc/utils/get-error-message'
import { useWorkspace } from '@/lib/workspace-context'
import { useExclusiveTask } from '@/hooks/use-exclusive-task'
import { dismissUndoFor, useUndoNotification } from '@/hooks/use-undo-notification'
import { useObservedDelete } from '@/hooks/use-observed-delete'
import { useRequestAssignees } from './use-request-assignees'
import { useCivilDateTimeDraft } from '@/hooks/use-civil-date-time-draft'
import { useEditConflictFeedback } from '@/hooks/use-edit-conflict-feedback'
import { getRequestConflictFields } from './request-conflict-fields'

type UseRequestDetailOptions = {
    request: Request
    syncRequest: (request: Request) => void
    assigneesEnabled?: boolean
    onArchiveChanged?: () => void
    onDeleted?: () => void
}

export function useRequestDetail({ request, syncRequest, assigneesEnabled = true, onArchiveChanged, onDeleted }: UseRequestDetailOptions) {
    const navigate = useNavigate()
    const { currentWorkspaceId, role } = useWorkspace()
    const scope = `${currentWorkspaceId ?? ''}:${request.id}`
    const operation = useExclusiveTask(scope)
    const canUpdate = role?.can_update === true
    const canEdit = canUpdate && !operation.state.isPending
    const { toast } = useFeedback()
    const notifyUndo = useUndoNotification()
    const { state: { requestCategories }, actions: { removeRequest } } = useRequests()
    const store = useRequestStore(request, { syncRequest, scope })
    const dueDate = useCivilDateTimeDraft({
        scope, value: store.state.draft.dueDate, original: store.state.original.dueDate,
        dateId: 'due-date', timeId: 'due-time', required: true, onChange: changeDueDate,
    })
    const isDirty = store.state.isDirty || dueDate.isInvalid
    const canDelete = Boolean(currentWorkspaceId && role?.can_delete === true && !isDirty)
    const assigneeStore = useRequestAssignees(request.id, { enabled: assigneesEnabled, isBusy: operation.state.isPending })
    const saveFeedback = useSaveFeedback({ save: persist, discard: discardDraft, scope, successTitle: 'Request saved', errorTitle: "Couldn't save request", errorMessage: 'The request could not be saved.' })
    const { discard } = saveFeedback.actions
    const conflictFeedback = useEditConflictFeedback({ store, fields: getRequestConflictFields(requestCategories), canResolve: canEdit, clearError: saveFeedback.actions.clear, onUseLatest })

    function onUseLatest(field: string): void {
        if (field === 'dueDate') dueDate.reset()
    }

    function changeDueDate(instant: string | null): void {
        if (canEdit && instant) store.actions.updateField('dueDate', instant)
    }

    async function persist(): Promise<void> {
        dueDate.validate()
        await store.actions.save()
    }

    function discardDraft(): void {
        dueDate.reset()
        store.actions.discard()
    }
    const handleSave = useCallback(async () => {
        if (role?.can_update !== true || store.state.hasConflicts) return false
        if (dueDate.isInvalid) return saveFeedback.actions.save()
        return await operation.actions.run(saveFeedback.actions.save) ?? false
    }, [dueDate.isInvalid, operation.actions, role, saveFeedback.actions, store.state.hasConflicts])

    const updateField = useCallback(<K extends keyof Request>(field: K, value: Request[K]) => {
        if (canEdit) store.actions.updateField(field, value)
    }, [canEdit, store.actions])

    /** Puts the request back in the status it had before archiving, failing if it changed since. */
    const undoArchive = useCallback(async (archived: Request, previous: Request) => {
        try {
            syncRequest(await updateRequestStatus(archived.id, previous.status, archived.updatedAt))
        } catch (error) {
            toast({ title: "Couldn't undo", description: getErrorMessage(error, 'The request could not be restored.'), variant: 'error' })
        }
    }, [syncRequest, toast])

    const handleArchiveToggle = useCallback(async () => {
        if (role?.can_update !== true || isDirty) return
        await operation.actions.run(async (signal) => {
            try {
                const isArchived = request.status === 'archived'
                const changeStatus = isArchived ? unarchiveRequest : archiveRequest
                const saved = await changeStatus(request.id, request.updatedAt)
                if (signal.aborted) return
                store.actions.reset(saved)
                syncRequest(saved)
                if (isArchived) toast({ title: 'Request unarchived', variant: 'success' })
                else notifyUndo('Request archived', function revert() { void undoArchive(saved, request) }, saved.title, `request:${saved.id}`)
                onArchiveChanged?.()
            } catch (error) {
                if (signal.aborted) return
                if (error instanceof MocApiError && (error.code === 'stale_request' || error.status === 404)) {
                    try {
                        const latest = await fetchRequestById(request.id, currentWorkspaceId ?? undefined)
                        if (signal.aborted) return
                        if (latest) {
                            store.actions.reset(latest)
                            syncRequest(latest)
                        } else removeRequest(request.id)
                    } catch {
                        if (signal.aborted) return
                    }
                }
                toast({ title: "Couldn't update request", description: getErrorMessage(error, 'The request status could not be updated.'), variant: 'error' })
            }
        })
    }, [currentWorkspaceId, isDirty, notifyUndo, onArchiveChanged, operation.actions, removeRequest, request, role, store.actions, syncRequest, toast, undoArchive])

    function closeDeletedRequest() {
        if (onDeleted) onDeleted()
        else navigate('/requests')
    }

    async function remove(target: Request, expectedUpdatedAt: string, signal: AbortSignal) {
        if (!currentWorkspaceId) return
        await deleteRequest(target.id, expectedUpdatedAt, currentWorkspaceId)
        removeRequest(target.id)
        // A deleted request can no longer be un-archived, so its pending Undo closes with it.
        dismissUndoFor(`request:${target.id}`)
        if (signal.aborted) return
        store.actions.discard()
        toast({ title: 'Request deleted', variant: 'success' })
        closeDeletedRequest()
    }

    async function refresh(target: Request, signal: AbortSignal): Promise<boolean> {
        if (!currentWorkspaceId) return false
        const latest = await fetchRequestById(target.id, currentWorkspaceId)
        if (signal.aborted) return false
        if (latest) {
            syncRequest(latest)
        } else {
            removeRequest(target.id)
            closeDeletedRequest()
        }
        return Boolean(latest)
    }

    const deletion = useObservedDelete({ scope, label: 'request', description: 'This permanently deletes the request and its associated data. This action cannot be undone.', canDelete, operation, remove, refresh })

    function openDeleteModal() { deletion.open(store.state.original) }

    return {
        meta: { canEdit, canUpdate, canDelete: canDelete && !operation.state.isPending, isBusy: operation.state.isPending },
        assigneeList: { ...assigneeStore.state, onAddMember: assigneeStore.actions.addMember, onRemoveMember: assigneeStore.actions.removeMember, onRetry: assigneeStore.actions.retry },
        deleteDialog: deletion.dialog,
        saveError: store.state.hasConflicts ? null : saveFeedback.state.error,
        conflictFeedback,
        dueDate: dueDate.field,
        store: { state: { ...store.state, isDirty }, actions: { ...store.actions, updateField } },
        actions: {
            discard,
            handleArchiveToggle,
            handleSave,
            openDeleteModal,
        },
    }
}
