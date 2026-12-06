import type { Broadcast } from "@moc/types/broadcast/broadcast"
import type { FilePartition } from "@moc/utils/file-constraints"
import { useEffect, useRef, useState } from "react"
import { BroadcastPlaylistReviewError, BroadcastSaveUnconfirmedError, BroadcastWriteSizeError } from "@/data/broadcast-save"
import { useSaveFeedback } from "@/hooks/use-save-feedback"
import { useBroadcastAttempt } from "./use-broadcast-attempt"
import { useTaskLifetime } from "@/hooks/use-task-lifetime"
import type { BroadcastUploadSubmit } from "./broadcast-editor-types"
import { useBroadcastFiles } from "./use-broadcast-files"

type BroadcastUploadOptions = { broadcast: Broadcast; disabled?: boolean; onOpenChange: (open: boolean) => void; onSubmit: (params: BroadcastUploadSubmit) => Promise<void>; open: boolean }

export function useBroadcastUpload({ broadcast, disabled = false, onOpenChange, onSubmit, open }: BroadcastUploadOptions) {
  const scope = `${broadcast.workspaceId}:${broadcast.id}:${open}`
  const tasks = useTaskLifetime(scope)
  const submittingRef = useRef<AbortController | null>(null)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [error, setError] = useState<string | undefined>()
  const [discardChangesOpen, setDiscardChangesOpen] = useState(false)
  const files = useBroadcastFiles({ kind: broadcast.kind, scope })
  const getAttempt = useBroadcastAttempt(scope, broadcast.workspaceId, broadcast.kind)
  const feedback = useSaveFeedback({ save: saveUpload, discard: files.actions.reset, scope, errorTitle: "Couldn't upload files", errorMessage: "The files could not be uploaded." })
  const isReconciling = feedback.state.cause instanceof BroadcastSaveUnconfirmedError
  const isReviewing = feedback.state.cause instanceof BroadcastPlaylistReviewError
  const isValidationError = feedback.state.cause instanceof BroadcastWriteSizeError
  const isLocked = disabled || isSubmitting || isReconciling || isReviewing
  const retryInstruction = disabled ? "You need edit access to retry the previous save." : "Retry the previous save to confirm the result."
  const saveError = isReconciling
    ? { title: "Upload save unconfirmed", description: `These files may already be in the playlist. ${retryInstruction}` }
    : feedback.state.error

  useEffect(() => {
    submittingRef.current = null
    setIsSubmitting(false)
    setDiscardChangesOpen(false)
    if (open) setError(undefined)
  }, [broadcast.id, broadcast.workspaceId, open])

  async function saveUpload(submission: BroadcastUploadSubmit): Promise<void> {
    try {
      await onSubmit(submission)
    } catch (error) {
      if (!submission.signal?.aborted && submission.attempt?.input && !(error instanceof BroadcastSaveUnconfirmedError)) {
        throw new BroadcastSaveUnconfirmedError(error)
      }
      throw error
    }
  }

  async function submit() {
    if (!open || submittingRef.current || disabled || isReviewing || files.state.isChecking) return
    if (files.state.items.length === 0) {
      setError("Add at least one file to the playlist.")
      return
    }
    setError(undefined)
    const controller = tasks.start()
    if (controller.signal.aborted) return
    submittingRef.current = controller
    if (!isReconciling) files.actions.markUploadsQueued()
    setIsSubmitting(true)
    try {
      const saved = await feedback.actions.save({ attempt: getAttempt(), items: files.state.items, onUploadStatusChange: files.actions.captureUploadStatus(), signal: controller.signal })
      if (controller.signal.aborted || !saved) return
      files.actions.reset()
      onOpenChange(false)
    } finally {
      tasks.finish(controller)
      if (submittingRef.current === controller) {
        submittingRef.current = null
        setIsSubmitting(false)
      }
    }
  }

  function cancel() {
    if (submittingRef.current || isReviewing) return
    if (isReconciling) { setDiscardChangesOpen(true); return }
    discardChanges()
  }

  function discardChanges() {
    feedback.actions.discard()
    setDiscardChangesOpen(false)
    onOpenChange(false)
  }

  function cancelDiscardChanges() { setDiscardChangesOpen(false) }

  async function addFiles(batch: FilePartition): Promise<void> {
    if (!isLocked && !submittingRef.current) await files.actions.addFiles(batch)
  }

  function changeCaptions(key: string, file: File | null): void {
    if (!isLocked && !submittingRef.current) files.actions.changeCaptions(key, file)
  }

  function removeItem(key: string): void {
    if (!isLocked && !submittingRef.current) files.actions.removeItem(key)
  }

  function reorderItems(activeId: string, overId: string): void {
    if (!isLocked && !submittingRef.current) files.actions.reorderItems(activeId, overId)
  }

  return {
    state: { ...files.state, discardChangesOpen, error, saveError, isSubmitting, isLocked, isReconciling, isReviewing, isValidationError },
    actions: { addFiles, changeCaptions, dismissRejections: files.actions.dismissRejections, removeItem, reorderItems, cancel, cancelDiscardChanges, discardChanges, submit },
    meta: { submitLabel: isSubmitting ? "Uploading…" : isReconciling ? "Retry previous save" : "Save", canSubmit: !disabled && !isSubmitting && !files.state.isChecking },
  }
}
