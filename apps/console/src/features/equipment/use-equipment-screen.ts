import { useCallback, useEffect, useState } from 'react'
import { createEquipment } from '@/data/mutate-equipment'
import { useViewQuery } from '@/hooks/use-view-query'
import { randomId } from '@moc/utils/random-id'
import { useIsLandscape } from '@moc/ui/hooks/use-is-landscape'
import type { Equipment, EquipmentCategory } from '@moc/types/equipment'
import type { EquipmentDraft } from '@moc/sdk/equipment'
import { useEquipment } from './equipment-provider'
import { useEquipmentFilters } from './use-equipment-filters'
import { useWorkspace } from '@/lib/workspace-context'
import { useListDetailSelection } from '@/hooks/use-list-detail-selection'
import { CreatedRecordReviewError } from '@/utils/created-record-review-error'

const equipmentViews = ['list', 'kanban'] as const

type NewEquipment = {
  name: string
  serialNumber: string
  category: EquipmentCategory
  location: string
}

export function useEquipmentScreen() {
  const { role, currentWorkspaceId } = useWorkspace()
  const canCreate = role?.can_create === true
  const [view, setView] = useViewQuery(equipmentViews, 'list')
  const isLandscape = useIsLandscape()
  const { state: equipmentState, actions: equipmentActions } = useEquipment()
  const { loadEquipment, addEquipment } = equipmentActions
  const [createOpen, setCreateOpen] = useState(false)
  const filters = useEquipmentFilters(equipmentState.equipment)
  const activeView = isLandscape && view === 'kanban' ? 'list' : view
  const detail = useListDetailSelection<Equipment>(equipmentState.equipment, { isLoading: equipmentState.isInitialLoadingEquipment })
  const { close: closeDetail, select: selectEquipment } = detail.actions

  useEffect(() => { void loadEquipment() }, [loadEquipment])
  useEffect(() => {
    if (activeView !== 'list') closeDetail()
  }, [activeView, closeDetail])

  const create = useCallback(async ({ name, serialNumber, category, location }: NewEquipment, attemptId?: string): Promise<void> => {
    if (!canCreate) throw new Error('You no longer have permission to add equipment.')
    const equipment: EquipmentDraft = { id: attemptId ?? randomId(), name, serialNumber, category, status: 'available', location, lastActiveDate: new Date().toISOString(), thumbnail: null }
    const saved = await createEquipment(equipment)
    addEquipment(saved)
    if (saved.name !== name || saved.serialNumber !== serialNumber || saved.category !== category || saved.location !== location) {
      throw new CreatedRecordReviewError('Equipment was already added. Your newer details are kept here; review the saved item before editing it.', `/equipment/${saved.id}`)
    }
  }, [addEquipment, canCreate])

  function changeView(nextView: string) {
    setView(nextView)
  }

  function openCreate() {
    if (canCreate) setCreateOpen(true)
  }

  return {
    state: { activeView, isLandscape, createOpen, detailOpen: detail.state.isOpen, selectedEquipment: detail.state.selectedItem, isInitialLoading: equipmentState.isInitialLoadingEquipment },
    actions: { changeView, closeDetail, selectEquipment, setCreateOpen, openCreate, create, retry: equipmentActions.retryEquipment },
    meta: { canCreate, kitsWorkspaceId: role?.can_read && (role.can_create || role.can_update || role.can_delete) ? currentWorkspaceId : null, filters, isFiltered: filters.hasResultFilters || equipmentState.equipment.length > 0, error: equipmentState.equipmentError },
  }
}
