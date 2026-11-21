import { useCallback } from 'react'
import { deleteEquipment } from '@/data/mutate-equipment'
import { useFeedback } from '@moc/ui/components/feedback/feedback-provider'
import { fetchEquipmentById } from '@/data/fetch-equipment'
import { equipmentCategoryLabel, equipmentStatusLabel, type Equipment } from '@moc/types/equipment'
import type { EditConflictFields } from '@moc/utils/edit-conflict-details'
import { useEditConflictFeedback } from '@/hooks/use-edit-conflict-feedback'
import { useEquipment } from './equipment-provider'
import { useEquipmentStore } from './use-equipment-store'
import { useWorkspace } from '@/lib/workspace-context'
import { useExclusiveTask } from '@/hooks/use-exclusive-task'
import { useObservedDelete } from '@/hooks/use-observed-delete'
import { useSaveFeedback } from '@/hooks/use-save-feedback'

const conflictFields: EditConflictFields<Equipment> = {
  name: { label: 'Name' },
  category: { label: 'Category', format: equipment => equipmentCategoryLabel[equipment.category] },
  status: { label: 'Status', format: equipment => equipmentStatusLabel[equipment.status] },
  location: { label: 'Location' },
}

export function useEquipmentEditor(equipment: Equipment, onDeleted?: () => void) {
  const { toast } = useFeedback()
  const { currentWorkspaceId, role } = useWorkspace()
  const scope = `${currentWorkspaceId ?? ''}:${equipment.id}`
  const operation = useExclusiveTask(scope)
  const canUpdate = role?.can_update === true
  const canEdit = canUpdate && !operation.state.isPending
  const { actions: { syncEquipment, removeEquipment, removeBookingItemsByEquipmentId } } = useEquipment()
  const store = useEquipmentStore(equipment, { syncEquipment, scope })
  const canDelete = Boolean(currentWorkspaceId && role?.can_delete === true && !store.state.isDirty)

  const saveFeedback = useSaveFeedback({ save: store.actions.save, discard: store.actions.discard, scope, successTitle: 'Equipment saved', errorTitle: 'Failed to save equipment', errorMessage: 'The equipment item could not be saved.' })

  const conflictFeedback = useEditConflictFeedback({ store, fields: conflictFields, canResolve: canEdit, clearError: saveFeedback.actions.clear })

  const save = useCallback(async () => {
    if (role?.can_update !== true || store.state.hasConflicts) return false
    return await operation.actions.run(saveFeedback.actions.save) ?? false
  }, [operation.actions, role, saveFeedback.actions, store.state.hasConflicts])
  const updateField = useCallback(<K extends keyof Equipment>(field: K, value: Equipment[K]) => {
    if (canEdit) store.actions.updateField(field, value)
  }, [canEdit, store.actions])
  async function remove(target: Equipment, expectedUpdatedAt: string, signal: AbortSignal) {
    if (!currentWorkspaceId) return
    await deleteEquipment(target.id, expectedUpdatedAt, currentWorkspaceId)
    removeEquipment(target.id)
    removeBookingItemsByEquipmentId(target.id)
    if (signal.aborted) return
    store.actions.discard()
    toast({ title: 'Equipment deleted', variant: 'success' })
    onDeleted?.()
  }

  async function refresh(target: Equipment, signal: AbortSignal): Promise<boolean> {
    if (!currentWorkspaceId) return false
    const latest = await fetchEquipmentById(target.id, currentWorkspaceId)
    if (signal.aborted) return false
    if (latest) {
      syncEquipment(latest)
    } else {
      removeEquipment(target.id)
      removeBookingItemsByEquipmentId(target.id)
      onDeleted?.()
    }
    return Boolean(latest)
  }

  const deletion = useObservedDelete({ scope, label: 'equipment', description: 'This permanently deletes the equipment and its associated data. This action cannot be undone.', canDelete, operation, remove, refresh })

  function openDelete() { deletion.open(store.state.original) }

  return { store: { ...store, actions: { ...store.actions, updateField } }, meta: { canEdit, canUpdate, canDelete: canDelete && !operation.state.isPending, isBusy: operation.state.isPending }, deleteDialog: deletion.dialog, state: { saveError: store.state.hasConflicts ? null : saveFeedback.state.error, conflictFeedback }, actions: { save, discard: saveFeedback.actions.discard, openDelete } }
}
