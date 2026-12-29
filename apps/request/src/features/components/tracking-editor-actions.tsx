import { useRegisterTrackingEditGuard, type TrackingEditGuard } from "@/features/hooks/use-tracking-editor"
import { Button } from "@moc/ui/components/controls/button"
import { Alert } from "@moc/ui/components/feedback/alert"
import { EditConflictFeedback } from "@moc/ui/components/feedback/edit-conflict-feedback"
import { useRef, type ComponentProps } from "react"
import { Spinner } from "@moc/ui/components/feedback/spinner"
import { PublicFlow } from "@/features/components/public-flow"

type TrackingEditorActionsProps = {
  saving: boolean
  isDirty: boolean
  onSave: TrackingEditGuard["save"]
  registerEditorGuard: (guard: TrackingEditGuard | null) => void
  error: string | null
  onCancel: () => void
  notice: string | null
  canRefresh: boolean
  refreshing: boolean
  saveDisabled: boolean
  onRefresh: () => void
  conflictFeedback: ComponentProps<typeof EditConflictFeedback>
}

export function TrackingEditorActions({ saving, isDirty, onSave, registerEditorGuard, error, onCancel, notice, canRefresh, refreshing, saveDisabled, onRefresh, conflictFeedback }: TrackingEditorActionsProps) {
  const saveRef = useRef<HTMLButtonElement>(null)
  const cancelRef = useRef<HTMLButtonElement>(null)
  useRegisterTrackingEditGuard(isDirty, onSave, registerEditorGuard)

  return (
      <PublicFlow.Actions>
        {error && <Alert title="Couldn't save changes" description={error} variant="error" />}
        <EditConflictFeedback {...conflictFeedback} focusOnResolved={saveDisabled || !isDirty ? cancelRef : saveRef} />
        {notice && <Alert title="Review your changes" description={notice} />}
        {canRefresh && <Button type="button" variant="secondary" onClick={onRefresh} disabled={refreshing}>{refreshing ? 'Loading latest details…' : 'Load latest details'}</Button>}
        <Button ref={saveRef} type="submit" disabled={saveDisabled}>{saving ? <Spinner size="sm" /> : "Save changes"}</Button>
        <Button type="button" variant="secondary" ref={cancelRef} onClick={onCancel}>Cancel</Button>
      </PublicFlow.Actions>
  )
}
