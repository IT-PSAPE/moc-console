import { Navigate } from 'react-router-dom'
import { PublicLayout } from '@/features/components/public-layout'
import { routes } from '@/screens/console-routes'
import { Label, Paragraph, Title } from '@moc/ui/components/display/text'
import { Button } from '@moc/ui/components/controls/button'
import { Copy, ShareNetwork as ShareAndroid } from '@phosphor-icons/react'
import { useConfirmation } from './use-confirmation'
import { PublicFlow } from '@/features/components/public-flow'
import { ColorSchemeImage } from '@moc/ui/components/display/color-scheme-image'
import { Alert } from '@moc/ui/components/feedback/alert'

export function ConfirmationScreen() {
  const { state, actions, meta, headingRef } = useConfirmation()
  const confirmationState = state.confirmation

  if (!confirmationState?.trackingCode) {
    return <Navigate to={routes.publicHome} replace />
  }

  const { trackingCode, title } = confirmationState

  return (
    <PublicLayout className="py-12 portrait:py-8">
      <ColorSchemeImage lightSrc="/assets/light/icon_check.avif" darkSrc="/assets/dark/icon_check.avif" alt="" width="240" height="240" className="mx-auto mb-8 size-60" />
      <Title.h1 ref={headingRef} tabIndex={-1} className="title-h3 scroll-mt-20 text-center">Submission received</Title.h1>
      {confirmationState.detailsChanged && <Alert className="mx-auto mt-6 max-w-sm" title="Your earlier submission was received" description={state.canStartAnother ? 'Your revised details are saved as a draft.' : undefined} />}

      {title && (
        <div className="mt-6 flex min-w-0 w-full flex-col items-center gap-1 text-center">
          <Label.xs className="text-tertiary uppercase tracking-wider">{meta.typeLabel}</Label.xs>
          <Title.h5 className="min-w-0 max-w-full [overflow-wrap:anywhere]">{title}</Title.h5>
        </div>
      )}

      {confirmationState.kind === 'booking' && (
        <Paragraph.sm className="mx-auto mt-3 max-w-sm text-center text-secondary">Use your tracking code to see what the equipment team allocates.</Paragraph.sm>
      )}

      <div className="mt-8 flex w-full flex-col items-center gap-3">
        <Paragraph.md className="text-secondary">Save this tracking code</Paragraph.md>
        <Button.Surface aria-label="Copy tracking code" className="flex w-full max-w-sm items-center justify-center gap-3 rounded-xl border border-secondary bg-secondary/50 px-5 py-3 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-border-brand" onClick={actions.copy}>
          <Title.h6 className="select-all font-mono tracking-widest">{trackingCode}</Title.h6>
          <Copy aria-hidden="true" className="size-4 text-tertiary" />
        </Button.Surface>
        <Paragraph.sm className="max-w-sm text-center text-tertiary">Keep this code private. Anyone who has it can view, update, or delete this submission.</Paragraph.sm>
      </div>

      <Paragraph.sm role="status" aria-atomic="true" data-outcome={state.shareFeedback?.outcome} className="mx-auto mt-3 min-h-lh max-w-sm text-center text-success data-[outcome=error]:text-error">
        {state.shareFeedback && <span key={state.shareFeedback.attempt}>{state.shareFeedback.message}</span>}
      </Paragraph.sm>

      <PublicFlow.Actions className="mx-auto mt-5 max-w-sm">
        {confirmationState.detailsChanged && <Button onClick={actions.viewSubmittedRecord} className="rounded-full">View submitted record</Button>}
        {state.canStartAnother && <Button variant="secondary" onClick={actions.startAnother} disabled={state.startingAnother} className="rounded-full">Start another with these changes</Button>}
        {state.draftError && <Alert variant="error" title={state.draftError} />}
        <Button variant="secondary" icon={<ShareAndroid />} onClick={actions.share} className="rounded-full px-6 py-3">
          Share tracking details
        </Button>
        <Button variant="secondary" onClick={actions.backToHome} className="rounded-full px-6 py-3">
          Back to home
        </Button>
      </PublicFlow.Actions>
    </PublicLayout>
  )
}
