import { getEditConflictDetails, type EditConflictFields } from '@moc/utils/edit-conflict-details'
import type { EditConflictChoice } from '@moc/utils/reconcile-edit'
import type { useEditableStore } from './use-editable-store'

type EditConflictFeedbackOptions<Data extends { id: string }> = {
  store: ReturnType<typeof useEditableStore<Data>>
  fields: EditConflictFields<Data>
  canResolve: boolean
  clearError: () => void
  onUseLatest?: (field: string) => void
}

export function useEditConflictFeedback<Data extends { id: string }>({ store, fields, canResolve, clearError, onUseLatest }: EditConflictFeedbackOptions<Data>) {
  const { conflicts, draft, original } = store.state

  function onResolve(id: string, choice: EditConflictChoice): void {
    if (!canResolve) return
    if (choice === 'latest') onUseLatest?.(id)
    store.actions.resolveConflict(id, choice)
    clearError()
  }

  return { conflicts: getEditConflictDetails(conflicts, draft, original, fields), onResolve, disabled: !canResolve }
}
