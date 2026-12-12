import { ProviderCreateRecovery } from "./provider-create-recovery"
import { Accordion } from "@moc/ui/components/display/accordion"
import { Paragraph } from "@moc/ui/components/display/text"
import { Button } from "@moc/ui/components/controls/button"
import { Checkbox } from "@moc/ui/components/form/checkbox"
import { Alert } from "@moc/ui/components/feedback/alert"
import { Fieldset } from "@moc/ui/components/form/fieldset"
import { Modal } from "@moc/ui/components/overlays/modal"
import { UnsavedChangesDialog } from "@moc/ui/components/overlays/unsaved-changes-dialog"
import type { NotifyDestination } from "@moc/types/streams"
import type { Stream, StreamPreset } from "@moc/types/streams/stream"
import { useStreamFormCloseGuard } from "./create-stream-drafts-context"
import { NotifyDestinationField } from "./notify-destination-field"
import { StreamAdvancedSection } from "./stream-advanced-section"
import { StreamBasicFields } from "./stream-basic-fields"
import { StreamOptionsSection } from "./stream-options-section"
import { StreamThumbnailField } from "./stream-thumbnail-field"
import { YouTubeBroadcastReview } from "./youtube-broadcast-review"
import { useYouTubeBroadcastReview } from "./use-youtube-broadcast-review"
import { useStreamForm, type StreamFormData } from "./use-stream-form"
import { useRef } from "react"

type StreamFormProps = {
  initialTitle?: string;
  initialScheduledAt?: string;
  open: boolean
  onOpenChange: (open: boolean) => void
  onSubmit: (params: StreamFormData) => Promise<void> | void
  reviewCreateAttemptOnOpen?: boolean
  stream?: Stream | null
  preset?: StreamPreset | null
}

export function StreamForm({ open, onOpenChange, onSubmit, stream, preset, initialTitle, initialScheduledAt, reviewCreateAttemptOnOpen = true }: StreamFormProps) {
  const { state, actions, meta } = useStreamForm({ open, onOpenChange, onSubmit, stream, preset, initialTitle, initialScheduledAt, reviewCreateAttemptOnOpen })
  const reviewPanelRef = useRef<HTMLElement>(null)
  const reviewTriggerRef = useRef<HTMLButtonElement>(null)
  const youtubeReview = useYouTubeBroadcastReview(state.creation.reviewScope, open && !meta.isEditing && reviewCreateAttemptOnOpen, reviewPanelRef, reviewTriggerRef)
  const submitLabel = state.isSubmitting
    ? meta.isEditing ? "Updating…" : "Creating…"
    : meta.isEditing ? "Update stream" : "Create stream"

  useStreamFormCloseGuard("youtube", meta.isDirty, actions.requestClose)

  function handleNotifyChange(destinations: NotifyDestination[]) {
    actions.update("notifyDestinations", destinations)
  }

  const feedback = <ProviderCreateRecovery error={state.saveError} resetError={state.creation.error} reviewAction={<Button ref={reviewTriggerRef} variant="secondary" disabled={state.creation.isReviewing || youtubeReview.state.isLoading} onClick={youtubeReview.actions.open}>{youtubeReview.state.isLoading ? "Reviewing…" : "Review YouTube"}</Button>} canReset={state.creation.canReset} isReviewing={state.creation.isReviewing} onReset={actions.resetAfterReview} />

  return (
    <>
      <Modal.Form onSubmit={actions.handleSubmit}>
      <Modal.Content aria-busy={state.isSubmitting}>
        {state.creation.priorAttemptError ? <Alert title="Couldn't check for an earlier YouTube request" description={state.creation.priorAttemptError} variant="warning" action={<Button variant="secondary" onClick={actions.retryPriorAttemptCheck}>Retry check</Button>} /> : null}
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
          onUpdate={actions.update}
        />

        <StreamThumbnailField
          hasSelection={state.thumbSelection !== null}
          selectionName={state.thumbName}
          previewUrl={state.thumbSelection ? state.thumbPreviewUrl : meta.isEditing ? meta.stream?.thumbnailUrl ?? null : null}
          status={state.thumbStatus}
          errorMessage={state.thumbError}
          thumbnailUrlInput={state.thumbnailUrlInput}
          thumbnailMode={state.thumbnailMode}
          onUpdate={actions.update}
          onFileSelect={actions.handleFileSelect}
          onFilesChange={actions.handleThumbnailFilesChange}
          onUrlConfirm={actions.handleThumbnailUrlConfirm}
          onClear={actions.clearThumbnail}
        />

        {!meta.isEditing ? <NotifyDestinationField value={state.notifyDestinations} onChange={handleNotifyChange} /> : null}

        {!meta.isEditing ? (
          <Checkbox checked={state.savePreset} onChange={actions.handleSavePresetChange}>
            <Paragraph.sm>Remember these settings</Paragraph.sm>
          </Checkbox>
        ) : null}

        <Accordion type="multiple">
          <StreamOptionsSection
            categoryId={state.categoryId}
            tags={state.tags}
            tagInput={state.tagInput}
            playlistId={state.playlistId}
            options={state.options}
            onUpdate={actions.update}
            onTagKeyDown={actions.handleTagKeyDown}
            onTagBlur={actions.handleTagInputBlur}
            onRemoveTag={actions.handleRemoveTag}
          />
          <StreamAdvancedSection
            latencyPreference={state.latencyPreference}
            enableDvr={state.enableDvr}
            enableEmbed={state.enableEmbed}
            enableAutoStart={state.enableAutoStart}
            enableAutoStop={state.enableAutoStop}
            onUpdate={actions.update}
          />
        </Accordion>
        </Fieldset>
        {state.creation.canReset && feedback}
        <YouTubeBroadcastReview isOpen={youtubeReview.state.isOpen} isLoading={youtubeReview.state.isLoading} error={youtubeReview.state.error} channelTitle={youtubeReview.state.channelTitle} broadcasts={youtubeReview.state.broadcasts} studioHref={youtubeReview.meta.studioHref} panelRef={reviewPanelRef} copiedId={youtubeReview.state.copiedId} onCopyLink={youtubeReview.actions.copyLink} onRetry={youtubeReview.actions.retry} onClose={youtubeReview.actions.close} />
      </Modal.Content>

      <Modal.Footer feedback={state.creation.canReset ? null : feedback}>
        <Button variant="secondary" onClick={actions.requestClose}>Cancel</Button>
        <Button type="submit" disabled={!meta.canSubmit}>{submitLabel}</Button>
      </Modal.Footer>
      </Modal.Form>
      <UnsavedChangesDialog open={state.discardChangesOpen} onSave={actions.handleSubmit} onDiscard={actions.discardChanges} onCancel={actions.cancelDiscardChanges} isSaving={state.isSubmitting} feedback={feedback} />
    </>
  )
}
