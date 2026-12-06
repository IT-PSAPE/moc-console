import { useEffect, useMemo, useRef, useState, type ChangeEvent, type KeyboardEvent } from "react"
import type { Venue } from "@moc/types/venues"
import { isManagedOptionNameAvailable, normalizeManagedOptionLabel } from "@moc/ui/components/form/use-managed-option-picker"
import { useManagedVenueOptions } from "@/features/venues/use-managed-venue-option-resource"
import { useWorkspace } from "@/lib/workspace-context"
import { useCreateIntent } from "@/hooks/use-create-intent"
import { useSaveFeedback } from "@/hooks/use-save-feedback"
import { useTaskLifetime } from "@/hooks/use-task-lifetime"
import { useFeedback } from "@moc/ui/components/feedback/feedback-provider"

type WorkspaceEditState = { workspaceId: string | null; editingId: string | null; editName: string; saving: boolean }
type WorkspaceTextState = { workspaceId: string | null; value: string }

export function useVenueCatalog() {
  const venues = useManagedVenueOptions()
  const { role, currentWorkspaceId } = useWorkspace()
  const { toast } = useFeedback()
  const pending = useRef<AbortController | null>(null)
  const tasks = useTaskLifetime(`${currentWorkspaceId}`)
  useEffect(() => { pending.current = null }, [currentWorkspaceId])
  const [searchState, setSearchState] = useState<WorkspaceTextState>({ workspaceId: currentWorkspaceId, value: "" })
  const [newNameState, setNewNameState] = useState<WorkspaceTextState>({ workspaceId: currentWorkspaceId, value: "" })
  const [createState, setCreateState] = useState({ workspaceId: currentWorkspaceId, isOpen: false })
  const [createAttempted, setCreateAttempted] = useState(false)
  if (createState.workspaceId !== currentWorkspaceId) setCreateState({ workspaceId: currentWorkspaceId, isOpen: false })
  const search = searchState.workspaceId === currentWorkspaceId ? searchState.value : ""
  const newName = newNameState.workspaceId === currentWorkspaceId ? newNameState.value : ""
  const [editState, setEditState] = useState<WorkspaceEditState>({ workspaceId: currentWorkspaceId, editingId: null, editName: "", saving: false })
  const currentEdit = editState.workspaceId === currentWorkspaceId ? editState : { workspaceId: currentWorkspaceId, editingId: null, editName: "", saving: false }
  const createFeedback = useSaveFeedback({ save: persistCreate, discard: closeCreate, scope: `${currentWorkspaceId}:${createState.isOpen}`, successTitle: "Venue added", errorTitle: "Couldn't add venue", errorMessage: "Please try again." })
  const editFeedback = useSaveFeedback({ save: persistRename, discard: cancelEdit, scope: `${currentWorkspaceId}:${currentEdit.editingId}`, successTitle: "Venue updated", errorTitle: "Couldn't update venue", errorMessage: "Please try again." })
  const activeFeedback = useSaveFeedback({ save: persistActive, discard: cancelEdit, scope: `${currentWorkspaceId}`, errorTitle: "Couldn't update venue", errorMessage: "Please try again." })
  const canCreate = role?.can_create === true
  const canUpdate = role?.can_update === true
  const normalizedNewName = normalizeManagedOptionLabel(newName)
  const newNameError = createAttempted && !nameAvailable(normalizedNewName) ? (normalizedNewName ? "A venue with this name already exists." : "Enter a name.") : undefined
  const visibleVenues = useMemo(() => venues.options.filter((venue) => venue.name.toLowerCase().includes(search.trim().toLowerCase())), [search, venues.options])

  function changeSearch(event: ChangeEvent<HTMLInputElement>) { setSearchState({ workspaceId: currentWorkspaceId, value: event.currentTarget.value }) }
  function resetSearch() { setSearchState({ workspaceId: currentWorkspaceId, value: "" }) }
  function changeNewName(event: ChangeEvent<HTMLInputElement>) { if (pending.current) return; setNewNameState({ workspaceId: currentWorkspaceId, value: event.currentTarget.value }) }
  function openCreate() {
    if (!canCreate || currentEdit.saving) return
    setNewNameState({ workspaceId: currentWorkspaceId, value: "" })
    setCreateAttempted(false)
    setCreateState({ workspaceId: currentWorkspaceId, isOpen: true })
  }
  useCreateIntent({ venue: canCreate ? openCreate : undefined })
  function changeCreateOpen(open: boolean) {
    if (currentEdit.saving) return
    if (open) openCreate()
    else {
      setCreateState({ workspaceId: currentWorkspaceId, isOpen: false })
      setNewNameState({ workspaceId: currentWorkspaceId, value: "" })
      setCreateAttempted(false)
    }
  }
  function closeCreate() { changeCreateOpen(false) }
  function beginEdit(venue: Venue) { if (pending.current) return; setEditState({ ...currentEdit, editingId: venue.id, editName: venue.name }) }
  function changeEditName(event: ChangeEvent<HTMLInputElement>) { if (pending.current) return; setEditState({ ...currentEdit, editName: event.currentTarget.value }) }
  function cancelEdit() { if (pending.current) return; setEditState({ ...currentEdit, editingId: null, editName: "" }) }
  function handleEditKeyDown(venue: Venue, event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === "Enter") { event.preventDefault(); void saveEdit(venue) }
    if (event.key === "Escape") { event.preventDefault(); cancelEdit() }
  }
  function nameAvailable(name: string, excludeId?: string) {
    return isManagedOptionNameAvailable(name, venues.options, (venue) => venue.name, (venue) => venue.id, excludeId)
  }
  function beginEditFor(venue: Venue) { return () => beginEdit(venue) }
  function editKeyDownFor(venue: Venue) { return (event: KeyboardEvent<HTMLInputElement>) => handleEditKeyDown(venue, event) }
  function saveEditFor(venue: Venue) { return () => void saveEdit(venue) }
  function changeActiveFor(venue: Venue) { return (active: boolean) => void changeActive(venue, active) }

  async function persistCreate(name: string, signal: AbortSignal): Promise<void> { await venues.create(name); signal.throwIfAborted() }
  async function persistRename(venue: Venue, name: string, signal: AbortSignal): Promise<void> { await venues.rename(venue, name); signal.throwIfAborted() }
  async function persistActive(venue: Venue, active: boolean, signal: AbortSignal): Promise<void> { await venues.changeActive(venue, active); signal.throwIfAborted() }
  function startSaving(): AbortController | null {
    if (pending.current) return null
    const controller = tasks.start()
    if (controller.signal.aborted) return null
    pending.current = controller
    setEditState({ ...currentEdit, saving: true })
    return controller
  }
  function finishSaving(controller: AbortController): void {
    tasks.finish(controller)
    if (pending.current === controller) {
      pending.current = null
      if (!controller.signal.aborted) setEditState((current) => ({ ...current, saving: false }))
    }
  }

  async function create() {
    const name = normalizeManagedOptionLabel(newName)
    if (!canCreate || !createState.isOpen) return
    if (!nameAvailable(name)) { setCreateAttempted(true); return }
    const controller = startSaving()
    if (!controller) return
    try {
      if (await createFeedback.actions.save(name, controller.signal) && !controller.signal.aborted) {
        setNewNameState({ workspaceId: currentWorkspaceId, value: "" })
        setCreateState({ workspaceId: currentWorkspaceId, isOpen: false })
      }
    } finally { finishSaving(controller) }
  }

  async function saveEdit(venue: Venue) {
    const name = normalizeManagedOptionLabel(currentEdit.editName)
    if (!canUpdate || !nameAvailable(name, venue.id) || currentEdit.editingId !== venue.id) return
    const controller = startSaving()
    if (!controller) return
    try {
      if (await editFeedback.actions.save(venue, name, controller.signal) && !controller.signal.aborted) setEditState((current) => ({ ...current, editingId: null, editName: "" }))
    } finally { finishSaving(controller) }
  }

  async function changeActive(venue: Venue, active: boolean) {
    if (!canUpdate) return
    const controller = startSaving()
    if (!controller) return
    try {
      if (await activeFeedback.actions.save(venue, active, controller.signal) && !controller.signal.aborted) toast({ title: active ? "Venue available" : "Venue marked unavailable", variant: "success" })
    } finally { finishSaving(controller) }
  }

  return { state: { search, newName, newNameError, createOpen: createState.workspaceId === currentWorkspaceId && createState.isOpen, editingId: currentEdit.editingId, editName: currentEdit.editName, saving: currentEdit.saving, createError: createFeedback.state.error, updateError: editFeedback.state.error ?? activeFeedback.state.error, visibleVenues }, actions: { changeSearch, resetSearch, changeNewName, openCreate, changeCreateOpen, closeCreate: createFeedback.actions.discard, beginEditFor, changeEditName, cancelEdit: editFeedback.actions.discard, saveEditFor, changeActiveFor, create, editKeyDownFor, retry: () => venues.load(true), nameAvailable }, meta: { canCreate, canUpdate, error: venues.error, isLoading: venues.isLoading, isInitialLoading: venues.isInitialLoading } }
}
