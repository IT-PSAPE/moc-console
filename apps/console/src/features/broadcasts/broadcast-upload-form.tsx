import type { BroadcastKind } from "@moc/types/broadcast/broadcast"
import { Button } from "@moc/ui/components/controls/button"
import { Alert } from "@moc/ui/components/feedback/alert"
import { Notification } from "@moc/ui/components/feedback/notification"
import { Modal } from "@moc/ui/components/overlays/modal"
import { UnsavedChangesDialog } from "@moc/ui/components/overlays/unsaved-changes-dialog"
import { BroadcastPlaylistField } from "./broadcast-playlist-field"
import type { useBroadcastUpload } from "./use-broadcast-upload"

type BroadcastUploadFormProps = { editor: ReturnType<typeof useBroadcastUpload>; kind: BroadcastKind }

export function BroadcastUploadForm({ editor: { state, actions, meta }, kind }: BroadcastUploadFormProps) {
  const blockingError = state.isReconciling || state.isReviewing

  function handleFilesAdd(batch: Parameters<typeof actions.addFiles>[0]) { void actions.addFiles(batch) }
  function handleSubmit() { void actions.submit() }

  return (
    <>
      {state.saveError && !blockingError && !state.isValidationError ? <Notification title={state.saveError.title} description={state.saveError.description} variant="error" /> : null}
      <Modal.Form onSubmit={handleSubmit}>
      <Modal.Content>
        {state.saveError && state.isValidationError ? <Alert title={state.saveError.title} description={state.saveError.description} variant="error" /> : null}
        <BroadcastPlaylistField
          error={state.error}
          isChecking={state.isChecking}
          isLocked={state.isLocked}
          isSaving={state.isSubmitting}
          items={state.items}
          kind={kind}
          onCaptionsChange={actions.changeCaptions}
          onFilesAdd={handleFilesAdd}
          onItemReorder={actions.reorderItems}
          onItemRemove={actions.removeItem}
          onRejectionsDismiss={actions.dismissRejections}
          rejections={state.rejections}
          uploadProgress={state.uploadProgress}
        />
      </Modal.Content>
      <Modal.Footer feedback={blockingError && state.saveError ? <Alert title={state.saveError.title} description={state.saveError.description} variant="error" /> : undefined}>
        {state.isReviewing ? <Button onClick={actions.discardChanges}>Review playlist</Button> : (
          <>
            <Button variant="secondary" disabled={state.isSubmitting} onClick={actions.cancel}>Cancel</Button>
            <Button disabled={!meta.canSubmit} focusableWhenDisabled={state.isSubmitting} aria-busy={state.isSubmitting || undefined} type="submit">{meta.submitLabel}</Button>
          </>
        )}
      </Modal.Footer>
      </Modal.Form>
      <UnsavedChangesDialog open={state.discardChangesOpen} onDiscard={actions.discardChanges} onCancel={actions.cancelDiscardChanges} message="Closing leaves the upload unconfirmed. Files already added stay in the playlist." />
    </>
  )
}
