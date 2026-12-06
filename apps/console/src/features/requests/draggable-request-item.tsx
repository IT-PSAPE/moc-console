import { useWorkspace } from '@/lib/workspace-context'
import { KanbanBoard } from '@moc/ui/components/display/kanban-board'
import type { Request } from '@moc/types/requests'
import { RequestItem } from './request-item'
import { useKanbanDrawerState } from '@/hooks/use-kanban-drawer-state'

export function DraggableRequestItem({ request }: { request: Request }) {
  const drawer = useKanbanDrawerState()
  const { role } = useWorkspace()
  return (
    <KanbanBoard.Item id={request.id} data={{ request }} disabled={drawer.state.isDrawerOpen || role?.can_update !== true}>
      <RequestItem request={request} onDrawerOpenChange={drawer.actions.setDrawerOpen} />
    </KanbanBoard.Item>
  )
}
