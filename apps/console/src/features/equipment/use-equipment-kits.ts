import { useEffect, useId, useRef, useState, type ChangeEvent } from 'react'
import { useQuery } from '@tanstack/react-query'
import { MocApiError } from '@moc/sdk/error'
import { BOOKABLE_EQUIPMENT, MAX_REQUESTED_EQUIPMENT_QUANTITY, type EquipmentKit, type RequestedEquipmentQuantities } from '@moc/types/equipment'
import { randomId } from '@moc/utils/random-id'
import { useWorkspace } from '@/lib/workspace-context'
import { inlineErrorQueryMeta } from '@/lib/console-query-policy'
import { workspaceResourceKey } from '@/data/workspace-cache-key'
import { createEquipmentKit, deleteEquipmentKit, fetchEquipmentKits, updateEquipmentKit } from '@/data/equipment-kits'
import { getErrorMessage } from '@moc/utils/get-error-message'

type KitEditor = {
  id: string
  updatedAt?: string
  name: string
  values: Record<string, string>
}

export function useEquipmentKits(workspaceId: string) {
  const { role } = useWorkspace()
  const [open, setOpen] = useState(false)
  const [editor, setEditor] = useState<KitEditor | null>(null)
  const [deleteKit, setDeleteKit] = useState<EquipmentKit | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const submittingRef = useRef(false)
  const editorEntry = useRef<'new' | 'existing' | null>(null)
  const focusId = useId()
  const kitNameId = `${focusId}-kit-name`
  const newKitId = `${focusId}-new-kit`
  const kitTriggerId = `${focusId}-open-kit`
  const closeId = `${focusId}-close`
  const cancelEditorId = `${focusId}-cancel-edit`
  const deleteTriggerId = `${focusId}-delete-kit`
  const [error, setError] = useState<string>()
  const [quantityRequiredError, setQuantityRequiredError] = useState<string>()
  const [deleteError, setDeleteError] = useState<string>()
  const canCreate = role?.can_create === true
  const canUpdate = role?.can_update === true
  const canDelete = role?.can_delete === true
  const kits = useQuery({
    queryKey: workspaceResourceKey(workspaceId, 'equipment-kits'),
    queryFn: () => fetchEquipmentKits(workspaceId),
    enabled: open && role?.can_read === true,
    meta: inlineErrorQueryMeta,
  })

  const selected = kits.data?.find(kit => kit.id === editor?.id)
  const canSave = Boolean(editor && (editor.updatedAt ? canUpdate : canCreate))
  const name = editor?.name.trim() ?? ''
  const quantities: RequestedEquipmentQuantities = Object.fromEntries(
    Object.entries(editor?.values ?? {}).filter(([, value]) => value !== '').map(([label, value]) => [label, Number(value)]),
  )
  const valuesValid = Object.values(quantities).every(value => Number.isInteger(value) && value >= 0 && value <= MAX_REQUESTED_EQUIPMENT_QUANTITY)
  const quantityError = valuesValid ? quantityRequiredError ?? '' : 'Enter whole quantities from 0 to 99.'
  const kitOptions = (kits.data ?? []).map(kit => ({ label: kit.name, value: kit.id }))

  const editorId = editor?.id
  useEffect(() => {
    if (!open || !editorEntry.current) return
    function focusCurrentView(): void {
      if (editorId) {
        const field = document.getElementById(kitNameId)
        const target = field?.matches(':enabled') ? field : document.getElementById(cancelEditorId)
        target?.focus()
      } else {
        const trigger = document.getElementById(editorEntry.current === 'existing' ? kitTriggerId : newKitId)
        const target = trigger?.matches(':enabled') ? trigger : document.getElementById(newKitId) ?? document.getElementById(closeId)
        target?.focus()
        editorEntry.current = null
      }
    }

    // The drawer restores focus to its popup on the first frame when a focused control unmounts.
    let frame = requestAnimationFrame(() => {
      frame = requestAnimationFrame(focusCurrentView)
    })
    return () => cancelAnimationFrame(frame)
  }, [open, editorId, kitNameId, cancelEditorId, kitTriggerId, newKitId, closeId])

  function restoreDeleteFocus(): HTMLElement | boolean {
    return document.getElementById(deleteTriggerId) ?? false
  }

  function changeOpen(next: boolean): void {
    if (submittingRef.current) return
    setOpen(next)
    if (!next) {
      editorEntry.current = null
      cancelEditor()
    }
  }

  function cancelEditor(): void {
    setEditor(null)
    setError(undefined)
    setQuantityRequiredError(undefined)
  }

  function startKit(): void {
    editorEntry.current = 'new'
    setError(undefined)
    setQuantityRequiredError(undefined)
    setEditor({ id: randomId(), name: '', values: {} })
  }

  function pickKit(id: string | null): void {
    const kit = kits.data?.find(entry => entry.id === id)
    if (!kit) return
    editorEntry.current = 'existing'
    const values = Object.fromEntries(Object.entries(kit.quantities).map(([label, value]) => [label, String(value)]))
    setEditor({ id: kit.id, updatedAt: kit.updatedAt, name: kit.name, values })
    setError(undefined)
    setQuantityRequiredError(undefined)
  }

  function changeName(event: ChangeEvent<HTMLInputElement>): void {
    if (editor) setEditor({ ...editor, name: event.target.value })
  }

  function changeQuantity(event: ChangeEvent<HTMLInputElement>): void {
    if (editor) {
      setEditor({ ...editor, values: { ...editor.values, [event.target.name]: event.target.value } })
      setQuantityRequiredError(undefined)
    }
  }

  function retry(): void {
    void kits.refetch()
  }

  async function save(): Promise<void> {
    if (!editor || !canSave || !name || [...name].length > 120 || !valuesValid || submittingRef.current) return
    setError(undefined)
    setQuantityRequiredError(undefined)
    const positive = Object.fromEntries(Object.entries(quantities).filter(([, value]) => value > 0))
    if (!Object.keys(positive).length) {
      setQuantityRequiredError('Enter a quantity for at least one item.')
      return
    }
    submittingRef.current = true
    setSubmitting(true)
    try {
      const draft = { id: editor.id, name, quantities: positive }
      const saved = editor.updatedAt
        ? await updateEquipmentKit({ ...draft, updatedAt: editor.updatedAt }, workspaceId)
        : await createEquipmentKit(draft, workspaceId)
      await kits.refetch()
      if (saved.name !== draft.name || BOOKABLE_EQUIPMENT.some(label => saved.quantities[label] !== draft.quantities[label])) {
        setEditor({ ...editor, updatedAt: saved.updatedAt })
        setError('This kit was already saved with different details. Save again to apply your changes.')
        return
      }
      cancelEditor()
    } catch (reason) {
      if (reason instanceof MocApiError && (reason.code === 'stale_equipment_kit' || reason.code === 'not_found')) retry()
      setError(getErrorMessage(reason, 'Try saving the kit again.'))
    } finally {
      submittingRef.current = false
      setSubmitting(false)
    }
  }

  function confirmDelete(): void {
    if (!selected || selected.updatedAt !== editor?.updatedAt) return
    setDeleteError(undefined)
    setDeleteKit(selected)
  }

  function changeDeleteOpen(next: boolean): void {
    if (!next && !submittingRef.current) {
      setDeleteKit(null)
      setDeleteError(undefined)
    }
  }

  async function remove(): Promise<void> {
    if (!deleteKit || !canDelete || submittingRef.current) return
    submittingRef.current = true
    setSubmitting(true)
    setDeleteError(undefined)
    try {
      await deleteEquipmentKit(deleteKit, workspaceId)
      await kits.refetch()
      setDeleteKit(null)
      cancelEditor()
    } catch (reason) {
      if (reason instanceof MocApiError && reason.code === 'stale_delete') retry()
      setDeleteError(getErrorMessage(reason, 'Try deleting the kit again.'))
    } finally {
      submittingRef.current = false
      setSubmitting(false)
    }
  }

  return {
    state: {
      open, editor, deleteKit, deleteError, submitting, error, quantityError, kitOptions,
      listError: kits.isError ? kits.error : null, loading: kits.isFetching, canCreate, canSave, canDelete: canDelete && selected?.updatedAt === editor?.updatedAt,
      saveDisabled: submitting || !name || !valuesValid,
    },
    meta: { kitNameId, newKitId, kitTriggerId, closeId, cancelEditorId, deleteTriggerId },
    actions: { changeOpen, cancelEditor, startKit, pickKit, changeName, changeQuantity, retry, save, confirmDelete, changeDeleteOpen, remove, restoreDeleteFocus },
  }
}
