import { useExclusiveTask } from '@/hooks/use-exclusive-task'
import { useObservedDelete } from '@/hooks/use-observed-delete'
import { useWorkspace } from '@/lib/workspace-context'
import type { Checklist } from '@moc/types/checklists'
import { useFeedback } from '@moc/ui/components/feedback/feedback-provider'
import { useChecklists } from './checklists-provider'
import { useChecklistPermissions } from './use-checklist-permissions'

export function useChecklistDelete(checklist: Checklist | null, onClose: (checklist: Checklist) => void) {
  const { currentWorkspaceId } = useWorkspace()
  const { canDelete } = useChecklistPermissions()
  const { actions: { removeChecklist, refreshChecklist } } = useChecklists()
  const { toast } = useFeedback()
  const scope = `${currentWorkspaceId ?? ''}:${checklist?.kind ?? ''}:${checklist?.id ?? ''}`
  const operation = useExclusiveTask(scope)

  async function remove(target: Checklist, expectedUpdatedAt: string, signal: AbortSignal): Promise<void> {
    await removeChecklist(target, expectedUpdatedAt, signal)
    if (signal.aborted) return
    toast({ title: 'Checklist deleted', variant: 'success' })
    onClose(target)
  }

  async function refresh(target: Checklist, signal: AbortSignal): Promise<boolean> {
    const exists = await refreshChecklist(target, signal)
    if (!exists && !signal.aborted) onClose(target)
    return exists
  }

  const deletion = useObservedDelete({
    scope,
    label: 'checklist',
    description: 'This permanently deletes the checklist and cannot be undone.',
    canDelete: canDelete && Boolean(currentWorkspaceId && checklist),
    operation, remove, refresh,
  })

  function openDelete(): void {
    if (checklist) deletion.open(checklist)
  }

  return { dialog: deletion.dialog, openDelete }
}
