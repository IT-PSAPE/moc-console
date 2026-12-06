import type { BroadcastKind } from "@moc/types/broadcast/broadcast"
import { useEffect, useMemo, useRef, useState, type ChangeEvent } from "react"
import { BroadcastWriteSizeError } from "@/data/broadcast-save"
import { BroadcastCreationPendingError } from "@/data/create-broadcast"
import { useSaveFeedback } from "@/hooks/use-save-feedback"
import { useBroadcastAttempt } from "./use-broadcast-attempt"
import { useTaskLifetime } from "@/hooks/use-task-lifetime"
import { useWorkspace } from "@/lib/workspace-context"
import type { BroadcastEditorErrors, BroadcastFormSubmit } from "./broadcast-editor-types"
import { getBroadcastEditorErrors } from "./broadcast-editor-validation"
import { useBroadcastFiles } from "./use-broadcast-files"

type BroadcastFormOptions = { onOpenChange: (open: boolean) => void; onSubmit: (params: BroadcastFormSubmit) => Promise<void>; open: boolean }

export function useBroadcastForm({ onOpenChange, onSubmit, open }: BroadcastFormOptions) {
  const { currentWorkspaceId } = useWorkspace()
  const scope = `${currentWorkspaceId}:${open}`
  const tasks = useTaskLifetime(scope)
  const submittingRef = useRef<AbortController | null>(null)
  const [title, setTitle] = useState("")
  const [description, setDescription] = useState("")
  const [kind, setKind] = useState<BroadcastKind>("audio")
  const [errors, setErrors] = useState<BroadcastEditorErrors>({})
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [discardChangesOpen, setDiscardChangesOpen] = useState(false)
  const files = useBroadcastFiles({ kind, scope })
  const getAttempt = useBroadcastAttempt(scope, currentWorkspaceId, kind)
  const feedback = useSaveFeedback({ save: onSubmit, discard: files.actions.reset, scope, errorTitle: "Couldn't create broadcast", errorMessage: "The broadcast could not be created." })
  const isReconciling = feedback.state.cause instanceof BroadcastCreationPendingError
  const isValidationError = feedback.state.cause instanceof BroadcastWriteSizeError
  const isEditingLocked = isSubmitting || isReconciling
  const isDirty = useMemo(() => title.trim().length > 0 || description.trim().length > 0 || files.state.items.length > 0, [description, files.state.items.length, title])

  useEffect(() => {
    submittingRef.current = null
    setIsSubmitting(false)
    if (!open) return
    setTitle("")
    setDescription("")
    setKind("audio")
    setErrors({})
    setDiscardChangesOpen(false)
  }, [currentWorkspaceId, open])

  function changeTitle(event: ChangeEvent<HTMLInputElement>) {
    if (isEditingLocked) return
    setTitle(event.target.value)
    setErrors((current) => ({ ...current, title: undefined }))
  }

  function changeDescription(event: ChangeEvent<HTMLTextAreaElement>) {
    if (!isEditingLocked) setDescription(event.target.value)
  }

  function changeKind(value: string) {
    if (isEditingLocked || value === kind) return
    setKind(value as BroadcastKind)
    files.actions.reset()
    setErrors((current) => ({ ...current, playlist: undefined }))
  }

  async function submit() {
    if (!open || submittingRef.current || files.state.isChecking) return
    const nextErrors = getBroadcastEditorErrors({ itemCount: files.state.items.length, title })
    setErrors(nextErrors)
    if (nextErrors.playlist || nextErrors.title) return
    const controller = tasks.start()
    if (controller.signal.aborted) return
    submittingRef.current = controller
    files.actions.markUploadsQueued()
    setIsSubmitting(true)
    try {
      const saved = await feedback.actions.save({ attempt: getAttempt(), description: description.trim(), items: files.state.items, kind, onUploadStatusChange: files.actions.captureUploadStatus(), title: title.trim(), signal: controller.signal })
      if (controller.signal.aborted || !saved) return
      setDiscardChangesOpen(false)
      onOpenChange(false)
    } finally {
      tasks.finish(controller)
      if (submittingRef.current === controller) {
        submittingRef.current = null
        setIsSubmitting(false)
      }
    }
  }

  function requestClose() {
    if (isSubmitting) return
    if (isDirty) { setDiscardChangesOpen(true); return }
    onOpenChange(false)
  }

  function discardChanges() { feedback.actions.discard(); setDiscardChangesOpen(false); onOpenChange(false) }
  function cancelDiscardChanges() { setDiscardChangesOpen(false) }

  return {
    state: { ...files.state, description, discardChangesOpen, errors, saveError: feedback.state.error, isEditingLocked, isReconciling, isSubmitting, isValidationError, items: files.state.items, kind, title, uploadProgress: files.state.uploadProgress },
    actions: { ...files.actions, changeDescription, changeKind, changeTitle, discardChanges, requestClose, cancelDiscardChanges, submit },
    meta: { submitLabel: isSubmitting ? "Creating…" : isReconciling ? "Retry previous save" : "Create broadcast" },
  }
}
