import type { FilePartition } from "@moc/utils/file-constraints"
import { BROADCAST_KIND_LABELS } from "@moc/types/broadcast/broadcast-constants"
import { Button } from "@moc/ui/components/controls/button"
import { Alert } from "@moc/ui/components/feedback/alert"
import { Notification } from "@moc/ui/components/feedback/notification"
import { FormField } from "@moc/ui/components/form/form-field"
import { Input } from "@moc/ui/components/form/input"
import { Radio, RadioGroup } from "@moc/ui/components/form/radio"
import { TextArea } from "@moc/ui/components/form/text-area"
import { Modal } from "@moc/ui/components/overlays/modal"
import { useModalCloseGuard } from "@moc/ui/components/overlays/use-modal-close-guard"
import { UnsavedChangesDialog } from "@moc/ui/components/overlays/unsaved-changes-dialog"
import { useId } from "react"
import type { BroadcastFormSubmit } from "./broadcast-editor-types"
import { BroadcastPlaylistField } from "./broadcast-playlist-field"
import { useBroadcastForm } from "./use-broadcast-form"

type BroadcastFormProps = {
  onOpenChange: (open: boolean) => void
  onSubmit: (params: BroadcastFormSubmit) => Promise<void>
  open: boolean
}

export function BroadcastForm({ onOpenChange, onSubmit, open }: BroadcastFormProps) {
  const { state, actions, meta } = useBroadcastForm({ onOpenChange, onSubmit, open })
  const fieldId = useId()
  const titleId = `${fieldId}-title`
  const descriptionId = `${fieldId}-description`
  const blockingError = state.isReconciling || Boolean(state.saveError?.reviewHref)

  useModalCloseGuard(actions.requestClose)

  function handleSubmit() {
    void actions.submit()
  }

  function handleFilesAdd(batch: FilePartition) {
    void actions.addFiles(batch)
  }

  return (
    <>
      {open && state.saveError && !blockingError && !state.isValidationError && !state.discardChangesOpen ? <Notification title={state.saveError.title} description={state.saveError.description} variant="error" /> : null}
      <Modal.Form onSubmit={handleSubmit}>
      <Modal.Content>
        {state.isValidationError && state.saveError ? <Alert title={state.saveError.title} description={state.saveError.description} variant="error" /> : null}
        <FormField label="Title" htmlFor={titleId} required>
          <Input
            id={titleId}
            aria-label="Broadcast title"
            name="broadcast-title"
            autoComplete="off"
            placeholder="Sunday service"
            value={state.title}
            onChange={actions.changeTitle}
            disabled={state.isEditingLocked}
          />
          {state.errors.title ? <FormField.Error>{state.errors.title}</FormField.Error> : null}
        </FormField>

        <FormField label="Description" htmlFor={descriptionId} optional>
          <TextArea
            id={descriptionId}
            aria-label="Broadcast description"
            name="broadcast-description"
            placeholder="What listeners are tuning into"
            value={state.description}
            onChange={actions.changeDescription}
            disabled={state.isEditingLocked}
          />
        </FormField>

        <FormField label="Media type" required>
          <RadioGroup name="broadcast-kind" value={state.kind} onValueChange={actions.changeKind} disabled={state.isEditingLocked} className="flex gap-6">
            <Radio value="audio">{BROADCAST_KIND_LABELS.audio}</Radio>
            <Radio value="video">{BROADCAST_KIND_LABELS.video}</Radio>
          </RadioGroup>
        </FormField>

        <BroadcastPlaylistField
          error={state.errors.playlist}
          isChecking={state.isChecking}
          isLocked={state.isEditingLocked}
          isSaving={state.isSubmitting}
          items={state.items}
          kind={state.kind}
          onCaptionsChange={actions.changeCaptions}
          onFilesAdd={handleFilesAdd}
          onItemReorder={actions.reorderItems}
          onItemRemove={actions.removeItem}
          onRejectionsDismiss={actions.dismissRejections}
          rejections={state.rejections}
          uploadProgress={state.uploadProgress}
        />
      </Modal.Content>

      <Modal.Footer feedback={blockingError && state.saveError && !state.discardChangesOpen ? <Alert title={state.saveError.title} description={state.saveError.description} variant="error" action={state.saveError.reviewHref ? <Button.Link variant="secondary" render={<a href={state.saveError.reviewHref} target="_blank" rel="noopener noreferrer" />}>Review saved broadcast</Button.Link> : undefined} /> : undefined}>
        <Button variant="secondary" disabled={state.isSubmitting} onClick={actions.requestClose}>Cancel</Button>
        <Button type="submit" disabled={state.isSubmitting || state.isChecking}>{meta.submitLabel}</Button>
      </Modal.Footer>
      </Modal.Form>
      <UnsavedChangesDialog open={state.discardChangesOpen} onSave={state.isReconciling ? undefined : handleSubmit} onDiscard={actions.discardChanges} onCancel={actions.cancelDiscardChanges} isSaving={state.isSubmitting} message={state.isReconciling ? "The previous save is unconfirmed. Closing this form leaves it unresolved." : undefined} error={state.saveError ? { title: state.saveError.title, description: state.saveError.description } : undefined} />
    </>
  )
}
