import { ProviderCreateRecovery } from "./provider-create-recovery"
import { Accordion } from "@moc/ui/components/display/accordion"
import { Paragraph } from "@moc/ui/components/display/text"
import { Button } from "@moc/ui/components/controls/button"
import { Checkbox } from "@moc/ui/components/form/checkbox"
import { Alert } from "@moc/ui/components/feedback/alert"
import { Fieldset } from "@moc/ui/components/form/fieldset"
import { Modal } from "@moc/ui/components/overlays/modal"
import { useModalCloseGuard } from "@moc/ui/components/overlays/use-modal-close-guard"
import { UnsavedChangesDialog } from "@moc/ui/components/overlays/unsaved-changes-dialog"
import type { Stream, StreamPreset } from "@moc/types/streams/stream"
import { NotifyDestinationField } from "./notify-destination-field"
import { StreamAdvancedSection } from "./stream-advanced-section"
import { StreamBasicFields } from "./stream-basic-fields"
import { StreamOptionsSection } from "./stream-options-section"
import { StreamThumbnailField } from "./stream-thumbnail-field"
import { useStreamForm, type StreamFormData } from "./use-stream-form"

type StreamFormProps = {
  initialTitle?: string;
  initialScheduledAt?: string;
  open: boolean
  onOpenChange: (open: boolean) => void
  onSubmit: (params: StreamFormData) => Promise<void> | void
  stream?: Stream | null
  preset?: StreamPreset | null
}

export function StreamForm({ open, onOpenChange, onSubmit, stream, preset, initialTitle, initialScheduledAt }: StreamFormProps) {
  const { state, actions, meta } = useStreamForm({ open, onOpenChange, onSubmit, stream, preset, initialTitle, initialScheduledAt })
  const submitLabel = state.isSubmitting
    ? meta.isEditing ? "Updating…" : "Creating…"
    : meta.isEditing ? "Update stream" : "Create stream"

  useModalCloseGuard(actions.requestClose)

  const feedback = <ProviderCreateRecovery error={state.saveError} resetError={state.creation.error} reviewHref={state.creation.reviewHref} canReset={state.creation.canReset} isReviewing={state.creation.isReviewing} onReset={actions.resetAfterReview} />

  return (
    <>
      <Modal.Form onSubmit={actions.handleSubmit}>
      <Modal.Content aria-busy={state.isSubmitting}>
        <Fieldset disabled={state.isSubmitting || state.creation.isReviewing}>
        {meta.stream?.pendingMetadata && <Alert title="Some YouTube metadata still needs to be applied" description={meta.stream.pendingMetadata.message} variant="warning" />}
        <StreamBasicFields
          title={state.title}
          titleError={state.titleError}
          description={state.description}
          scheduledStartTime={state.scheduledStartTime}
          startTimeError={state.startTimeError}
          privacyStatus={state.privacyStatus}
          isForKids={state.isForKids}
          onTitleChange={actions.updateTitle}
          onDescriptionChange={actions.updateDescription}
          onScheduledStartChange={actions.updateScheduledStartTime}
          onPrivacyChange={actions.updatePrivacyStatus}
          onIsForKidsChange={actions.updateIsForKids}
        />

        <StreamThumbnailField
          hasSelection={state.thumbSelection !== null}
          selectionName={state.thumbName}
          previewUrl={state.thumbSelection ? state.thumbPreviewUrl : meta.isEditing ? meta.stream?.thumbnailUrl ?? null : null}
          status={state.thumbStatus}
          errorMessage={state.thumbError}
          thumbnailUrlInput={state.thumbnailUrlInput}
          thumbnailMode={state.thumbnailMode}
          onModeChange={actions.updateThumbnailMode}
          onFileSelect={actions.handleFileSelect}
          onFilesChange={actions.handleThumbnailFilesChange}
          onUrlInputChange={actions.updateThumbnailUrlInput}
          onUrlConfirm={actions.handleThumbnailUrlConfirm}
          onClear={actions.clearThumbnail}
        />

        {!meta.isEditing ? <NotifyDestinationField value={state.notifyDestinations} onChange={actions.updateNotifyDestinations} /> : null}

        {!meta.isEditing ? (
          <Checkbox checked={state.savePreset} onChange={actions.handleSavePresetChange}>
            <div className="flex flex-col">
              <Paragraph.sm>Remember these settings</Paragraph.sm>
              <Paragraph.xs className="text-quaternary">Use these values as defaults for the next stream.</Paragraph.xs>
            </div>
          </Checkbox>
        ) : null}

        <Accordion type="multiple">
          <StreamOptionsSection
            categoryId={state.categoryId}
            tags={state.tags}
            tagInput={state.tagInput}
            playlistId={state.playlistId}
            options={state.options}
            onCategoryChange={actions.updateCategoryId}
            onTagInputChange={actions.updateTagInput}
            onTagKeyDown={actions.handleTagKeyDown}
            onTagBlur={actions.handleTagInputBlur}
            onRemoveTag={actions.handleRemoveTag}
            onPlaylistChange={actions.updatePlaylistId}
          />
          <StreamAdvancedSection
            latencyPreference={state.latencyPreference}
            enableDvr={state.enableDvr}
            enableEmbed={state.enableEmbed}
            enableAutoStart={state.enableAutoStart}
            enableAutoStop={state.enableAutoStop}
            onLatencyChange={actions.updateLatencyPreference}
            onDvrChange={actions.updateEnableDvr}
            onEmbedChange={actions.updateEnableEmbed}
            onAutoStartChange={actions.updateEnableAutoStart}
            onAutoStopChange={actions.updateEnableAutoStop}
          />
        </Accordion>
        </Fieldset>
      </Modal.Content>

      <Modal.Footer feedback={feedback}>
        <Button variant="secondary" onClick={actions.requestClose}>Cancel</Button>
        <Button type="submit" disabled={!meta.canSubmit}>{submitLabel}</Button>
      </Modal.Footer>
      </Modal.Form>
      <UnsavedChangesDialog open={state.discardChangesOpen} onSave={actions.handleSubmit} onDiscard={actions.discardChanges} onCancel={actions.cancelDiscardChanges} isSaving={state.isSubmitting} feedback={feedback} />
    </>
  )
}
