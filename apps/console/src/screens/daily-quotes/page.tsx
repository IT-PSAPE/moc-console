import { PencilSimple as EditPencil, Plus, Quotes as Quote, ArrowCounterClockwise as Undo, MagnifyingGlass as Search, Sun as SunLight } from '@moc/ui/icons'
import { DAILY_QUOTE_IMAGE_MAX_SIZE_BYTES, DAILY_QUOTE_IMAGE_TYPES, type DailyQuote } from '@moc/sdk/daily-quotes'
import { Button } from '@moc/ui/components/controls/button'
import { Card } from '@moc/ui/components/display/card'
import { Table } from '@moc/ui/components/display/table'
import { ListItemCard } from '@moc/ui/components/display/list-item-card'
import { Label, Paragraph } from '@moc/ui/components/display/text'
import { EmptyState } from '@moc/ui/components/feedback/empty-state'
import { RetryNotification } from '@moc/ui/components/feedback/retry-notification'
import { UnsavedChangesDialog } from '@moc/ui/components/overlays/unsaved-changes-dialog'
import { FormField } from '@moc/ui/components/form/form-field'
import { FileDropzone } from '@moc/ui/components/form/file-dropzone'
import { Input } from '@moc/ui/components/form/input'
import { TextArea } from '@moc/ui/components/form/text-area'
import { Toggle } from '@moc/ui/components/form/toggle'
import { CollapsingActionButton } from '@moc/ui/components/layout/collapsing-action-button'
import { Page } from '@moc/ui/components/layout/page'
import { Modal } from '@moc/ui/components/overlays/modal'
import { ResourceLoadError } from '@/components/feedback/resource-load-error'
import { useDailyQuotes } from '@/features/daily-quotes/use-daily-quotes'

export function DailyQuotesScreen() {
  const { state, actions, meta } = useDailyQuotes()

  function cancelDiscard(): void { actions.changeDiscardConfirmationOpen(false) }

  function renderQuote(quote: DailyQuote) {
    return <Table.Row key={quote.id}>
      <Table.Cell className="max-w-0 landscape:px-3">
        <Paragraph.sm className="line-clamp-3 whitespace-pre-wrap break-words text-primary landscape:line-clamp-none" title={quote.text}>{quote.text}</Paragraph.sm>
        {quote.attribution ? <Label.xs className="mt-1 block truncate text-tertiary" title={quote.attribution}>{quote.attribution}</Label.xs> : null}
        {quote.id === state.todayQuoteId && quote.active ? <ListItemCard.Meta className="mt-2"><ListItemCard.MetaItem icon={<SunLight />}>Today</ListItemCard.MetaItem></ListItemCard.Meta> : null}
      </Table.Cell>
      <Table.Cell className="landscape:px-2"><Toggle checked={quote.active} onChange={actions.changeActiveFor(quote)} disabled={!meta.canManage || state.isSaving} aria-label={`Quote active: ${quote.text}`}><span className="landscape:hidden">{quote.active ? 'Active' : 'Inactive'}</span></Toggle></Table.Cell>
      <Table.Cell className="text-right landscape:px-2"><div className="flex items-center justify-end gap-1">
        {quote.active ? <Button aria-label={`Use today: ${quote.text}`} icon={<SunLight />} variant="ghost" size="sm" className="shrink-0 whitespace-nowrap landscape:w-control-lg landscape:px-0" disabled={!meta.canUseToday(quote)} onClick={actions.selectTodayFor(quote)}><span className="landscape:hidden">Use today</span></Button> : null}
        <Modal.Trigger><Button.Icon aria-label={`Edit quote: ${quote.text}`} icon={<EditPencil />} variant="ghost" size="sm" disabled={!meta.canManage || state.isSaving} onClick={actions.editQuoteFor(quote)} /></Modal.Trigger>
      </div></Table.Cell>
    </Table.Row>
  }

  return <>
  <Modal open={state.editorOpen} onOpenChange={actions.changeEditorOpen} closeOnEscape={!state.isSaving} closeOnBackdropClick={!state.isSaving}><Page>
    <Page.Header>
      <Page.Heading><Page.Title>Daily quotes</Page.Title></Page.Heading>
      <Page.Controls>
        <Input aria-label="Search daily quotes" name="daily-quote-search" autoComplete="off" icon={<Search />} placeholder="Search quotes…" value={state.search} onChange={actions.changeSearch} />
        {meta.canManage && state.isOverridden ? <Button icon={<Undo />} variant="secondary" onClick={actions.restoreAutomaticRotation} disabled={state.isSaving}>Use automatic rotation</Button> : null}
        {meta.canManage ? <Modal.Trigger><CollapsingActionButton label="Add quote" icon={<Plus />} onClick={actions.openCreate} /></Modal.Trigger> : null}
      </Page.Controls>
    </Page.Header>
    <Page.Content>
      {meta.refreshError ? <RetryNotification title="Couldn't refresh quotes" description={meta.refreshError.message} onRetry={actions.retry} /> : null}
      {meta.selectionError ? <RetryNotification title="Couldn't load today's quote" description={meta.selectionError.message} onRetry={actions.retrySelection} /> : null}
      {meta.isInitialLoading ? <Page.CollectionLoading label="Loading daily quotes" /> : meta.error ? <ResourceLoadError title="Couldn't load daily quotes" error={meta.error} onRetry={actions.retry} /> : state.visibleQuotes.length ? <Card><Table className="w-full table-fixed">
        <Table.Head><Table.Row><Table.Header className="landscape:px-3">Quote</Table.Header><Table.Header className="w-36 landscape:w-20 landscape:px-2">Status</Table.Header><Table.Header className="w-44 text-right landscape:w-28 landscape:px-2">Actions</Table.Header></Table.Row></Table.Head>
        <Table.Body>{state.visibleQuotes.map(renderQuote)}</Table.Body>
      </Table></Card> : <EmptyState icon={<Quote />} title={state.search ? 'No quotes match your search' : 'No daily quotes yet'} />}
    </Page.Content>
    {meta.canManage ? <>
      <Modal.Portal><Modal.Backdrop /><Modal.Positioner><Modal.Panel>
        <Modal.Header>{state.editingId ? 'Edit quote' : 'Add quote'}</Modal.Header>
        <Modal.Form onSubmit={actions.save}>
        <Modal.Content className="flex flex-col gap-4">
          {state.revisedDraft ? <Paragraph.sm role="status" className="text-secondary">Retry the original save first. You can then apply your changes to the saved quote.</Paragraph.sm> : null}
          {state.recoveredCreation ? <Paragraph.sm role="status" className="text-secondary">Original quote saved. Select Save changes to apply this draft.</Paragraph.sm> : null}
          <FormField label="Quote" htmlFor="daily-quote-text" required>
            <TextArea id="daily-quote-text" name="daily-quote-text" aria-label="Quote" value={state.text} onChange={actions.changeText} rows={4} maxLength={meta.textLimit} disabled={state.isSaving} placeholder="Write a quote…" autoFocus />
            {state.textError ? <FormField.Error>{state.textError}</FormField.Error> : null}
          </FormField>
          <FormField label="Attribution" htmlFor="daily-quote-attribution" optional>
            <Input id="daily-quote-attribution" name="daily-quote-attribution" aria-label="Attribution" autoComplete="off" value={state.attribution} onChange={actions.changeAttribution} maxLength={meta.attributionLimit} disabled={state.isSaving} placeholder="Name or source" />
          </FormField>
          <FormField label="Banner image" optional disabled={state.isSaving}>
            {state.imagePreview && !state.imageInvalid ? (
              <img key={state.imagePreview} src={state.imagePreview} alt="Banner image preview" className="aspect-[3/1] w-full rounded-lg bg-secondary object-cover" onLoad={actions.imageLoaded} onError={actions.imageFailed} />
            ) : null}
            <FileDropzone
              accept={DAILY_QUOTE_IMAGE_TYPES.join(',')}
              maxSizeBytes={DAILY_QUOTE_IMAGE_MAX_SIZE_BYTES}
              minSizeBytes={1}
              fileName={state.imageName}
              onFilesChange={actions.changeImage}
              disabled={state.isSaving}
              placeholder={state.hasImage ? 'Replace banner image' : 'Choose a banner image'}
              hint="JPEG, PNG, or WebP · Up to 10 MB"
              className="min-h-0 flex-row items-center px-3 py-2.5 [&_p]:break-all"
            />
            {state.imageError ? <FormField.Error>{state.imageError}</FormField.Error> : null}
            {state.hasImage ? <Button variant="ghost" size="sm" className="self-start" onClick={actions.removeImage} disabled={state.isSaving}>{state.replacingImage ? 'Discard replacement' : 'Remove image'}</Button> : null}
          </FormField>
        </Modal.Content>
        {state.saveError ? <Paragraph.sm role="alert" className="px-5 pb-3 text-error">{state.saveError}</Paragraph.sm> : null}
        <Modal.Footer>
          {state.isUploading ? <Button variant="secondary" onClick={actions.cancelUpload}>Cancel upload</Button> : <Button variant="secondary" onClick={actions.closeEditor} disabled={state.isSaving}>Cancel</Button>}
          <Button type="submit" disabled={!meta.canSave}>{state.saveLabel}</Button>
        </Modal.Footer>
        </Modal.Form>
      </Modal.Panel></Modal.Positioner></Modal.Portal>
    </> : null}
  </Page></Modal>
    <UnsavedChangesDialog open={meta.discardConfirmationOpen} onDiscard={actions.discardEditorChanges} onCancel={cancelDiscard} message="Discard the unsaved quote changes and close the editor?" />
  </>
}
