import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import { updateWorkspace } from "@/data/mutate-workspace"
import { useWorkspace } from "@/lib/workspace-context"
import { useTaskLifetime } from "@/hooks/use-task-lifetime"
import { useSaveStatus } from "@/hooks/use-save-status"

type NameDraft = { workspaceId: string; value: string }
type SavedName = NameDraft & { previousName: string }

export function useWorkspaceSettings() {
  const { workspaces, currentWorkspaceId, refresh, role } = useWorkspace()
  const workspace = useMemo(() => workspaces.find(item => item.id === currentWorkspaceId) ?? null, [currentWorkspaceId, workspaces])
  const [draft, setDraft] = useState<NameDraft | null>(null)
  const draftRef = useRef<NameDraft | null>(null)
  const [confirmedName, setConfirmedName] = useState<SavedName | null>(null)
  const [isSaving, setIsSaving] = useState(false)
  const [saveError, setSaveError] = useState<Error | null>(null)
  const [validationError, setValidationError] = useState<string | null>(null)
  const saveRef = useRef<AbortController | null>(null)
  const tasks = useTaskLifetime(currentWorkspaceId ?? '')
  const savedName = confirmedName?.workspaceId === currentWorkspaceId && workspace?.name === confirmedName.previousName ? confirmedName.value : workspace?.name ?? ''
  const name = draft?.workspaceId === currentWorkspaceId ? draft.value : savedName
  const canManage = role?.can_manage_roles === true

  useEffect(() => {
    setIsSaving(false)
    setSaveError(null)
    setValidationError(null)
    saveRef.current = null
  }, [currentWorkspaceId])

  const setName = useCallback((value: string): void => {
    if (!currentWorkspaceId) return
    const nextDraft = { workspaceId: currentWorkspaceId, value }
    draftRef.current = nextDraft
    setDraft(nextDraft)
    setSaveError(null)
    setValidationError(null)
  }, [currentWorkspaceId])
  const trimmedName = name.trim()
  const hasChanges = workspace ? trimmedName !== savedName : false
  const saveStatus = useSaveStatus(isSaving, saveError !== null)

  async function save(): Promise<boolean> {
    if (!workspace || !canManage || saveRef.current) return false
    if (!hasChanges) return true
    if (!trimmedName) {
      setValidationError("Enter a workspace name.")
      return false
    }
    const controller = tasks.start()
    if (controller.signal.aborted) return false
    saveRef.current = controller
    setIsSaving(true)
    setSaveError(null)
    try {
      const updated = await updateWorkspace(workspace.id, { name: trimmedName })
      if (controller.signal.aborted) return false
      setConfirmedName({ workspaceId: workspace.id, previousName: workspace.name, value: updated.name })
      await refresh()
      if (controller.signal.aborted) return false
      const latestDraft = draftRef.current
      const savedCurrentDraft = latestDraft?.workspaceId === workspace.id && latestDraft.value === name
      if (savedCurrentDraft) {
        draftRef.current = null
        setDraft(null)
      }
      return savedCurrentDraft || latestDraft?.workspaceId !== workspace.id || latestDraft.value.trim() === updated.name
    } catch (error) {
      if (!controller.signal.aborted) setSaveError(error instanceof Error ? error : new Error('Please try again.'))
      return false
    } finally {
      tasks.finish(controller)
      if (saveRef.current === controller) {
        saveRef.current = null
        setIsSaving(false)
      }
    }
  }

  function discard(): void {
    draftRef.current = null
    setDraft(null)
    setSaveError(null)
    setValidationError(null)
  }

  return {
    state: { name, isSaving, saveStatus, validationError, saveError: saveError && { title: "Could not update workspace", description: saveError.message } },
    actions: { setName, save, discard },
    meta: { workspace, canManage, hasChanges },
  }
}
