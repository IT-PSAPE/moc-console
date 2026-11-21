import type { FilePartition } from "@moc/utils/file-constraints"
import { BROADCAST_KIND_LABELS } from "@moc/types/broadcast/broadcast-constants"
import { Button } from "@moc/ui/components/controls/button"
import { Alert } from "@moc/ui/components/feedback/alert"
import { Paragraph } from "@moc/ui/components/display/text"
import { FormField } from "@moc/ui/components/form/form-label"
import { Input } from "@moc/ui/components/form/input"
import { Radio, RadioGroup } from "@moc/ui/components/form/radio"
import { TextArea } from "@moc/ui/components/form/text-area"
import { Modal } from "@moc/ui/components/overlays/modal"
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
  const titleErrorId = `${fieldId}-title-error`
  const descriptionId = `${fieldId}-description`

  function handleSubmit() {
    void actions.submit()
  }

  function handleFilesAdd(batch: FilePartition) {
    void actions.addFiles(batch)
  }

  return (
    <>
      <Modal.Content>
        <FormField label="Title" htmlFor={titleId} required>
          <Input
            id={titleId}
            aria-label="Broadcast title"
            aria-describedby={state.errors.title ? titleErrorId : undefined}
            aria-invalid={Boolean(state.errors.title) || undefined}
            name="broadcast-title"
            autoComplete="off"
            placeholder="Sunday service"
            value={state.title}
            onChange={actions.changeTitle}
            disabled={state.isEditingLocked}
          />
          {state.errors.title ? <Paragraph.xs id={titleErrorId} role="alert" aria-live="polite" className="text-error">{state.errors.title}</Paragraph.xs> : null}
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

      <Modal.Footer feedback={state.saveError ? <Alert title={state.saveError.title} description={state.saveError.description} variant="error" action={state.saveError.reviewHref ? <Button.Link variant="secondary" render={<a href={state.saveError.reviewHref} target="_blank" rel="noopener noreferrer" />}>Review saved broadcast</Button.Link> : undefined} /> : undefined}>
        <Button variant="secondary" disabled={state.isSubmitting} onClick={actions.requestClose}>Cancel</Button>
        <Button disabled={state.isSubmitting || state.isChecking} onClick={handleSubmit}>{meta.submitLabel}</Button>
      </Modal.Footer>
      <UnsavedChangesDialog open={state.discardChangesOpen} onSave={state.isReconciling ? undefined : handleSubmit} onDiscard={actions.discardChanges} onCancel={actions.cancelDiscardChanges} isSaving={state.isSubmitting} message={state.isReconciling ? "The previous save is unconfirmed. Closing this form leaves it unresolved." : undefined} error={state.saveError ? { title: state.saveError.title, description: state.saveError.description } : undefined} />
    </>
  )
}
