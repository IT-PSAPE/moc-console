import { useLocation, useNavigate } from 'react-router-dom'
import { Button } from '@moc/ui/components/controls/button'
import { Input } from '@moc/ui/components/form/input'
import { Spinner } from '@moc/ui/components/feedback/spinner'
import { Alert } from '@moc/ui/components/feedback/alert'
import { Notification } from '@moc/ui/components/feedback/notification'
import { EmptyState } from '@moc/ui/components/feedback/empty-state'
import { UnsavedChangesDialog } from '@moc/ui/components/overlays/unsaved-changes-dialog'
import { ConfirmationDialog } from '@moc/ui/components/overlays/confirmation-dialog'
import { PublicLayout } from '@/features/components/public-layout'
import { TrackingResult } from '@/features/components/tracking-result'
import { TrackingRequestEditor } from '@/features/components/tracking-request-editor'
import { TrackingBookingEditor } from '@/features/components/tracking-booking-editor'
import { TrackingVenueEditor } from '@/features/components/tracking-venue-editor'
import { useTrackingLookup } from '@/features/hooks/use-tracking-lookup'
import { useTrackingFocus } from '@/features/hooks/use-tracking-focus'
import { useRecentSubmissions } from '@/features/hooks/use-recent-submissions'
import { RecentSubmissions } from '@/features/components/recent-submissions'
import { routes } from '@/screens/console-routes'
import { MagnifyingGlass as Search, FileMagnifyingGlass as PageSearch, PencilSimple as EditPencil, Trash } from '@moc/ui/icons'
import { FlowHeader } from '@/features/components/flow-header'
import { PublicFlow } from '@/features/components/public-flow'
import type { ChangeEvent, FormEvent } from 'react'

export function TrackScreen() {
  const navigate = useNavigate()
  const { state: routeState } = useLocation()
  const initialTrackingCode = typeof routeState?.trackingCode === 'string' ? routeState.trackingCode : undefined
  const { state, actions } = useTrackingLookup(initialTrackingCode)
  const { registerTrackingContent, codeRef, restoreSearchFocus } = useTrackingFocus(state.result, state.editing, state.deleteRecovery)
  const recent = useRecentSubmissions(!state.result && !state.loading)
  const missingAfterDelete = state.deleteRecovery === 'missing'
  const missingSubmission = (
    <EmptyState
      key={state.lookupMissVersion}
      icon={<PageSearch aria-hidden="true" />}
      title="No submission found"
      description={missingAfterDelete ? 'This submission is no longer available.' : 'No request or booking matches that tracking code. Double-check the code and try again.'}
    />
  )

  function handleSubmit(e: FormEvent) {
    e.preventDefault()
    void actions.lookup()
  }

  function handleBack(): void {
    void navigate(routes.publicHome)
  }

  function handleCodeChange(event: ChangeEvent<HTMLInputElement>) {
    actions.setCode(event.target.value)
  }

  function handleDeleteOpenChange(open: boolean) {
    if (!open) actions.closeDelete()
  }

  return (
    <PublicLayout className="py-8 portrait:py-6">
      <FlowHeader title="Track submission" description="Enter your tracking code to view its status." onBack={handleBack} />

      <PublicFlow>
        <form onSubmit={handleSubmit} className="my-8 flex gap-2 portrait:my-6">
          <Input
            ref={codeRef}
            aria-label="Tracking code"
            name="tracking-code"
            autoComplete="off"
            className="flex-1"
            icon={<Search />}
            placeholder="e.g. REQ-A1B2C3D4E5F6"
            value={state.code}
            onChange={handleCodeChange}
          />
          <Button type="submit" disabled={state.searchDisabled} focusableWhenDisabled={state.searchPending} aria-busy={state.searchPending || undefined}>
            Search
          </Button>
        </form>

        {state.error && <Alert className="mb-4" title={state.error} variant="error" />}

        {!state.result && !state.loading && <RecentSubmissions items={recent.state.items} onSelect={actions.lookupRecent} onRemove={recent.actions.remove} />}

        {state.notice && <Notification title={state.notice} variant="success" />}

        {state.loading && <div className="flex justify-center"><Spinner size="md" /></div>}

        <div ref={registerTrackingContent} role="group" aria-label={state.editing ? 'Edit submission details' : 'Submission details'} tabIndex={-1} className="min-w-0 scroll-mt-20 outline-none">
          <div role="status" aria-atomic="true">{state.lookupMissVersion !== null && missingSubmission}</div>
          {missingAfterDelete && missingSubmission}

          {state.result && !state.editing && (
            <>
              {state.deleteRecovery === 'refreshing' && <Alert className="mb-4" title="Loading the latest submission details…" />}
              {state.deleteRecovery === 'retry' && (
                <Alert
                  className="mb-4"
                  title="Could not load the latest details"
                  description="Refresh this submission before making any further changes."
                  variant="error"
                  action={<Button variant="secondary" size="sm" onClick={actions.retryDeleteRefresh}>Refresh details</Button>}
                />
              )}
              {state.deleteRecovery === 'review' && <Alert className="mb-4" title="This submission changed" description="Review the latest details below before confirming deletion again." />}
              {!state.canModify && !state.needsDeleteRefresh && (
                <Alert className="mb-4" title="Changes are closed" description="This submission has already started or reached a final status, so it can no longer be edited or deleted with the tracking code." />
              )}
              <TrackingResult data={state.result} />
              {state.canModify && !state.needsDeleteRefresh && (
                <PublicFlow.Actions>
                  <Button data-tracking-edit variant="secondary" icon={<EditPencil />} onClick={actions.beginEdit}>Edit details</Button>
                  <Button variant="danger-secondary" icon={<Trash />} onClick={actions.openDelete}>Delete submission</Button>
                </PublicFlow.Actions>
              )}
            </>
          )}

          {state.result?.type === 'request' && state.editing && <TrackingRequestEditor result={state.result} onSaved={actions.handleSaved} onRefreshed={actions.handleRefreshed} onCancel={actions.cancelEdit} registerEditorGuard={actions.registerEditorGuard} />}
          {state.result?.type === 'booking' && state.editing && <TrackingBookingEditor result={state.result} onSaved={actions.handleSaved} onRefreshed={actions.handleRefreshed} onCancel={actions.cancelEdit} registerEditorGuard={actions.registerEditorGuard} />}
          {state.result?.type === 'venue_booking' && state.editing && <TrackingVenueEditor result={state.result} onSaved={actions.handleSaved} onRefreshed={actions.handleRefreshed} onCancel={actions.cancelEdit} registerEditorGuard={actions.registerEditorGuard} />}
        </div>

      </PublicFlow>

      <UnsavedChangesDialog
        open={state.changePending}
        isSaving={state.savingChange}
        message="You have unsaved changes. Would you like to save them before leaving this editor?"
        onSave={actions.saveAndContinue}
        onDiscard={actions.discardAndContinue}
        onCancel={actions.cancelChange}
      />

      <ConfirmationDialog
        open={state.deleteOpen}
        onOpenChange={handleDeleteOpenChange}
        title={state.deleteRecovery === 'review' ? 'Delete the updated submission?' : 'Delete this submission?'}
        description="This permanently removes the request or booking. This action cannot be undone."
        confirmLabel="Delete submission"
        errorText={state.deleteError ?? undefined}
        isConfirming={state.deleting}
        onConfirm={actions.remove}
        finalFocus={state.deletionSucceeded ? restoreSearchFocus : undefined}
      />
    </PublicLayout>
  )
}
