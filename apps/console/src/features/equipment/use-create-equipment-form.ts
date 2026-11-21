import { useCallback, useState, type ChangeEvent } from 'react'
import type { EquipmentCategory } from '@moc/types/equipment'
import { useCreateSubmission } from '@/hooks/use-create-submission'
import { useWorkspace } from '@/lib/workspace-context'

type EquipmentDraft = {
  name: string
  serialNumber: string
  category: EquipmentCategory
  location: string
}

const initialState: EquipmentDraft = { name: '', serialNumber: '', category: 'camera', location: '' }

export function useCreateEquipmentForm(open: boolean, onCreate: (equipment: EquipmentDraft, attemptId?: string) => Promise<void>, onOpenChange: (open: boolean) => void) {
  const [form, setForm] = useState(initialState)
  const { currentWorkspaceId } = useWorkspace()
  const reset = useCallback(() => setForm(initialState), [])
  const canSubmit = form.name.trim().length > 0 && form.serialNumber.trim().length > 0
  const submission = useCreateSubmission({ open, canSubmit, create, reset, onOpenChange, scope: `create-equipment:${currentWorkspaceId ?? ''}`, successTitle: 'Equipment added', errorTitle: 'Failed to add equipment', errorMessage: 'The equipment item could not be added.' })

  function create(attemptId: string): Promise<void> {
    return onCreate({ name: form.name.trim(), serialNumber: form.serialNumber.trim(), category: form.category, location: form.location.trim() }, attemptId)
  }

  function changeName(event: ChangeEvent<HTMLInputElement>) {
    setForm((current) => ({ ...current, name: event.target.value }))
  }

  function changeSerialNumber(event: ChangeEvent<HTMLInputElement>) {
    setForm((current) => ({ ...current, serialNumber: event.target.value }))
  }

  function changeCategory(category: EquipmentCategory | null) {
    if (category !== null) setForm((current) => ({ ...current, category }))
  }

  function changeLocation(event: ChangeEvent<HTMLInputElement>) {
    setForm((current) => ({ ...current, location: event.target.value }))
  }

  const nameError = submission.state.attempted && !form.name.trim() ? 'Enter a name.' : undefined
  const serialNumberError = submission.state.attempted && !form.serialNumber.trim() ? 'Enter a serial number.' : undefined

  return { state: { form, nameError, serialNumberError, ...submission.state }, actions: { changeName, changeSerialNumber, changeCategory, changeLocation, ...submission.actions } }
}
