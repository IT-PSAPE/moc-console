import { useWorkspace } from '@/lib/workspace-context'
import { KanbanBoard } from '@moc/ui/components/display/kanban-board'
import type { Equipment } from '@moc/types/equipment'
import { EquipmentItem } from './equipment-item'
import { useKanbanDrawerState } from '@/hooks/use-kanban-drawer-state'

export function DraggableEquipmentItem({ equipment }: { equipment: Equipment }) {
  const drawer = useKanbanDrawerState()
  const { role } = useWorkspace()
  return (
    <KanbanBoard.Item id={equipment.id} data={{ equipment }} disabled={drawer.state.isDrawerOpen || role?.can_update !== true}>
      <EquipmentItem equipment={equipment} onDrawerOpenChange={drawer.actions.setDrawerOpen} />
    </KanbanBoard.Item>
  )
}
