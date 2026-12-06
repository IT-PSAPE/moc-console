import { useCallback, type ChangeEvent } from 'react'
import { deleteBooking } from '@/data/mutate-booking'
import { useFeedback } from '@moc/ui/components/feedback/feedback-provider'
import { fetchBookingById } from '@/data/fetch-equipment'
import { formatDateTime } from '@moc/utils/date-format'
import { compareTimestamps } from '@moc/utils/compare-timestamps'
import { bookingStatusLabel, type Booking, type BookingStatus } from '@moc/types/equipment'
import type { EditConflictFields } from '@moc/utils/edit-conflict-details'
import { useEditConflictFeedback } from '@/hooks/use-edit-conflict-feedback'
import { useBookingCollection } from './use-booking-collection'
import { useBookingStore } from './use-booking-store'
import { useEquipment } from './equipment-provider'
import { useWorkspace } from '@/lib/workspace-context'
import { useBookingAllocation } from './use-booking-allocation'
import { useBookingQuickAction } from './use-booking-quick-action'
import { useExclusiveTask } from '@/hooks/use-exclusive-task'
import { useObservedDelete } from '@/hooks/use-observed-delete'
import { useSaveFeedback } from '@/hooks/use-save-feedback'
import { useCivilDateTimeDraft } from '@/hooks/use-civil-date-time-draft'

function formatScheduleValue(value: string | null): string {
    return formatDateTime(value, { fallback: '' })
}

const conflictFields: EditConflictFields<Booking> = {
    bookedBy: { label: 'Booked by' },
    status: { label: 'Status', format: booking => bookingStatusLabel[booking.status] },
    checkedOutDate: { label: 'Planned checkout', format: booking => formatScheduleValue(booking.checkedOutDate) },
    expectedReturnAt: { label: 'Expected return', format: booking => formatScheduleValue(booking.expectedReturnAt) },
    returnedDate: { label: 'Returned', format: booking => formatScheduleValue(booking.returnedDate) },
}

export function useBookingEditor(booking: Booking, onDeleted?: () => void) {
    const { toast } = useFeedback()
    const { actions: { syncBooking, refreshEquipment, removeBooking } } = useEquipment()
    const { currentWorkspaceId, role } = useWorkspace()
    const scope = `${currentWorkspaceId ?? ''}:${booking.id}`
    const store = useBookingStore(booking, { syncBooking, scope })
    const { draft, original } = store.state
    const plannedCheckout = useCivilDateTimeDraft({
        scope, value: draft.checkedOutDate, original: original.checkedOutDate, dateId: 'checked-out-date', timeId: 'checked-out-time',
        onChange: changeCheckedOutDate, required: true,
    })
    const expectedReturn = useCivilDateTimeDraft({
        scope, value: draft.expectedReturnAt, original: original.expectedReturnAt, dateId: 'expected-return-date', timeId: 'expected-return-time',
        onChange: changeExpectedReturn, required: true,
    })
    const returned = useCivilDateTimeDraft({
        scope, value: draft.returnedDate, original: original.returnedDate, dateId: 'returned-date', timeId: 'returned-time',
        onChange: changeReturnedDate,
    })
    const hasInvalidSchedule = plannedCheckout.isInvalid || expectedReturn.isInvalid || returned.isInvalid
    const isDirty = store.state.isDirty || hasInvalidSchedule
    const operation = useExclusiveTask(scope)
    const allocation = useBookingAllocation(booking, isDirty || store.state.isSaving || operation.state.isPending)
    const canUpdate = role?.can_update === true
    const canEdit = canUpdate && !allocation.state.isSaving && !operation.state.isPending
    const canDelete = Boolean(currentWorkspaceId && role?.can_delete === true && !allocation.state.isSaving && !isDirty)

    const quickAction = useBookingQuickAction({ booking: store.state.original, disabled: !canEdit || isDirty, operation })
    const canCheckOutFromScan = quickAction.state.action?.status === 'checked_out' && quickAction.meta.canRun

    const collection = useBookingCollection({
        booking: store.state.draft,
        closeWhenComplete: !canCheckOutFromScan,
        onItemCollected: (item) => toast({ title: 'Item collected', description: item.equipmentName, variant: 'success' }),
        onItemAlreadyCollected: (item) => toast({ title: 'Already collected', description: `${item.equipmentName} was already scanned.`, variant: 'error' }),
        onUnknownCode: () => toast({ title: 'Item not in booking', description: 'That QR code does not match any equipment in this booking.', variant: 'error' }),
    })

    async function persist(): Promise<void> {
        plannedCheckout.validate()
        expectedReturn.validate()
        returned.validate()
        if ((draft.checkedOutDate !== original.checkedOutDate || draft.expectedReturnAt !== original.expectedReturnAt)
            && (compareTimestamps(draft.expectedReturnAt, draft.checkedOutDate) ?? 1) <= 0) {
            throw new Error('Expected return must be after checkout.')
        }
        await store.actions.save()
        void refreshEquipment().catch(() => undefined)
    }

    function discardDraft(): void {
        plannedCheckout.reset()
        expectedReturn.reset()
        returned.reset()
        store.actions.discard()
    }

    const saveWithFeedback = useSaveFeedback({
        save: persist,
        discard: discardDraft,
        scope,
        successTitle: 'Booking saved',
        errorTitle: "Couldn't save booking",
        errorMessage: 'The booking could not be saved.',
    })
    const conflictFeedback = useEditConflictFeedback({ store, fields: conflictFields, canResolve: canEdit, clearError: saveWithFeedback.actions.clear, onUseLatest })

    function onUseLatest(field: string): void {
        if (field === 'checkedOutDate') plannedCheckout.reset()
        if (field === 'expectedReturnAt') expectedReturn.reset()
        if (field === 'returnedDate') returned.reset()
    }

    const save = useCallback(async () => {
        if (role?.can_update !== true || allocation.state.isSaving || store.state.hasConflicts) return false
        if (hasInvalidSchedule) return saveWithFeedback.actions.save()
        return await operation.actions.run(saveWithFeedback.actions.save) ?? false
    }, [allocation.state.isSaving, hasInvalidSchedule, operation.actions, role, saveWithFeedback.actions, store.state.hasConflicts])

    async function remove(target: Booking, expectedUpdatedAt: string, signal: AbortSignal) {
        if (!currentWorkspaceId) return
        await deleteBooking(target.id, expectedUpdatedAt, currentWorkspaceId)
        removeBooking(target.id)
        void refreshEquipment().catch(() => undefined)
        if (signal.aborted) return
        store.actions.discard()
        toast({ title: 'Booking deleted', variant: 'success' })
        onDeleted?.()
    }

    async function refresh(target: Booking, signal: AbortSignal): Promise<boolean> {
        if (!currentWorkspaceId) return false
        const latest = await fetchBookingById(target.id, currentWorkspaceId)
        if (signal.aborted) return false
        if (latest) {
            syncBooking(latest)
        } else {
            removeBooking(target.id)
            void refreshEquipment().catch(() => undefined)
            onDeleted?.()
        }
        return Boolean(latest)
    }

    const deletion = useObservedDelete({ scope, label: 'booking', description: 'This permanently deletes the booking and cannot be undone.', canDelete, operation, remove, refresh })

    function openDelete() { deletion.open(store.state.original) }

    async function checkOutFromScan(): Promise<void> {
        if (quickAction.state.needsReview) collection.actions.closeScanner()
        if (await quickAction.actions.run()) collection.actions.closeScanner()
    }

    function selectStatus(status: BookingStatus) {
        if (!canEdit) return
        if (status === 'checked_out' && original.status === 'booked' && quickAction.state.needsReview) {
            if (!isDirty) void quickAction.actions.run()
            return
        }
        store.actions.updateField('status', status)
    }

    function changeBookedBy(event: ChangeEvent<HTMLInputElement>) {
        if (!canEdit) return
        store.actions.updateField('bookedBy', event.target.value)
    }

    function changeCheckedOutDate(instant: string | null): void {
        if (canEdit && instant) store.actions.updateField('checkedOutDate', instant)
    }

    function changeExpectedReturn(instant: string | null): void {
        if (canEdit && instant) store.actions.updateField('expectedReturnAt', instant)
    }

    function changeReturnedDate(instant: string | null): void {
        if (canEdit) store.actions.updateField('returnedDate', instant)
    }

    const schedule = {
        plannedCheckout: plannedCheckout.field,
        expectedReturn: expectedReturn.field,
        actualCheckout: draft.actualCheckedOutAt ? formatDateTime(draft.actualCheckedOutAt) : null,
        returned: returned.field,
    }

    return {
        store: { ...store, state: { ...store.state, isDirty } },
        collection,
        allocation,
        deleteDialog: deletion.dialog,
        state: { saveError: store.state.hasConflicts ? null : saveWithFeedback.state.error, conflictFeedback, schedule,
            disableCheckoutStatus: original.status === 'booked' && Boolean(quickAction.state.blockedReason || (quickAction.state.needsReview && isDirty)),
        },
        meta: { canEdit, canUpdate, canDelete: canDelete && !operation.state.isPending },
        quickAction: { label: quickAction.state.action?.label ?? '', pendingLabel: quickAction.state.action?.pendingLabel ?? '', isPending: quickAction.state.isPending, reason: quickAction.state.blockedReason, isVisible: quickAction.state.action !== null, isDisabled: !quickAction.meta.canRun || allocation.state.isSaving, run: quickAction.actions.run },
        reviewDialog: quickAction.reviewDialog,
        scanCheckOut: canCheckOutFromScan && collection.state.isComplete ? { label: 'Check out', onClick: checkOutFromScan, disabled: quickAction.state.isPending } : undefined,
        actions: { save, discard: saveWithFeedback.actions.discard, openDelete, selectStatus, changeBookedBy },
    }
}
