import { useCallback, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import type { Checklist } from '@moc/types/checklists'
import { getChecklistCounts } from './checklist-content'
import type { ChecklistAddRequest, ChecklistUpdate } from './checklist-types'
import { useChecklists } from './checklists-provider'
import { useChecklistDelete } from './use-checklist-delete'
import { useChecklistPermissions } from './use-checklist-permissions'
import { useCreateChecklistTemplate } from './use-create-checklist-template'

export function useChecklistPanel(checklist: Checklist, onClose: () => void) {
  const { actions: { updateChecklist } } = useChecklists()
  const navigate = useNavigate()
  const [addRequest, setAddRequest] = useState<ChecklistAddRequest>(null)
  const deletion = useChecklistDelete(checklist, onClose)
  const counts = getChecklistCounts(checklist)
  const permissions = useChecklistPermissions()
  const templateCreation = useCreateChecklistTemplate(checklist)

  const update = useCallback((change: ChecklistUpdate) => permissions.canEdit ? updateChecklist(checklist.id, change) : Promise.resolve(), [checklist.id, permissions.canEdit, updateChecklist])

  function openFullPage() {
    onClose()
    navigate(`/checklists/${checklist.id}`)
  }

  function updateName(name: string) { void update(current => ({ ...current, name })) }
  function updateDescription(description: string) { void update(current => ({ ...current, description })) }
  function updateContent(change: ChecklistUpdate) { void update(change) }
  function addItem() { if (permissions.canEdit) setAddRequest({ type: 'item', target: 'top' }) }
  function addSection() { if (permissions.canEdit) setAddRequest({ type: 'section' }) }
  function dismissAdd() { setAddRequest(null) }
  return {
    deleteDialog: deletion.dialog,
    state: { addRequest, ...templateCreation.state },
    actions: { addItem, addSection, close: onClose, ...templateCreation.actions, dismissAdd, openDelete: deletion.openDelete, openFullPage, updateDescription, updateChecklist: updateContent, updateName },
    meta: { ...counts, ...permissions },
  }
}
