import { useNavigate } from 'react-router-dom'
import { Button } from '@moc/ui/components/controls/button'
import { Alert } from '@moc/ui/components/feedback/alert'
import { Spinner } from '@moc/ui/components/feedback/spinner'
import { PublicLayout } from '@/features/components/public-layout'
import { VenueBookingDetails } from '@/features/components/venue-booking-details'
import { VenueBookingReview } from '@/features/components/venue-booking-review'
import { useVenueBookingForm } from '@/features/hooks/use-venue-booking-form'
import { useSubmissionConfirmation } from '@/features/hooks/use-submission-confirmation'
import { routes } from '@/screens/console-routes'
import { StepIndicatorBar } from '@/features/components/step-indicator-bar'
import { FlowHeader } from '@/features/components/flow-header'
import { PublicFlow } from '@/features/components/public-flow'
import { StepErrorSummary } from '@/features/components/step-error-summary'
import type { FormEvent } from 'react'

const stepLabels = ['Venue booking details', 'Review venue booking']

export function VenueScreen() {
  const navigate = useNavigate()
  const { state, actions, meta, availability } = useVenueBookingForm()
  const submitAndConfirm = useSubmissionConfirmation('venue', state, actions.submit)

  async function handleNext() {
    if (state.submitting) return
    if (!state.canContinue) {
      actions.explainBlocked()
      return
    }
    if (!actions.validateCurrentStep()) return

    if (meta.isLastStep) {
      await submitAndConfirm()
    } else {
      actions.nextStep()
    }
  }

  function handleBack() {
    if (state.step === 1) {
      navigate(routes.publicHome)
    } else {
      actions.prevStep()
    }
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    void handleNext()
  }

  if (state.recoveryReceipt) return null

  return (
    <PublicLayout className="py-8 portrait:py-6">
      <FlowHeader title="Book a venue" onBack={handleBack} />

      <PublicFlow as="form" noValidate onSubmit={handleSubmit}>
        <PublicFlow.Progress>
          <StepIndicatorBar currentStep={state.step} totalSteps={meta.totalSteps} />
        </PublicFlow.Progress>

        <StepErrorSummary errors={state.validationErrors} />

        <PublicFlow.Step step={state.step} aria-label={stepLabels[state.step - 1]}>
          {state.step === 1 && (
          <VenueBookingDetails
            data={state.data}
            venues={availability.state.venues}
            events={availability.state.events}
            listsLoading={availability.state.listsLoading}
            listsError={availability.state.listsError}
            onRetryLists={availability.actions.retryLists}
            slots={availability.state.slots}
            selectedSlotIds={state.selectedSlotIds}
            slotsLoading={availability.state.slotsLoading}
            slotsError={availability.state.slotsError}
            onRetrySlots={availability.actions.retrySlots}
            timeZone={availability.state.timeZone ?? undefined}
            today={availability.state.today}
            onChange={actions.setField}
            onVenueChange={actions.setVenue}
            onEventChange={actions.setEvent}
            onDateChange={actions.setBookingDate}
            onSlotsChange={actions.setSlots}
            onRecurrenceChange={actions.setRecurrence}
            errors={state.validationErrors}
          />
          )}
          {state.step === 2 && (
          <VenueBookingReview
            data={state.data}
            venueName={availability.state.selectedVenue?.name ?? (state.issue?.field === 'venue' ? 'Unavailable' : '—')}
            eventLabel={state.eventName ?? (state.issue?.field === 'event' ? 'Unavailable' : '—')}
            bookingWindow={state.bookingWindow}
            timeZone={availability.state.timeZone}
          />
          )}
        </PublicFlow.Step>

        <PublicFlow.Actions>
          {state.issue && <Alert title={state.issue.title} description={state.issue.description} variant="error" action={
            <Button type="button" variant="secondary" size="sm" onClick={actions.recoverSelection} disabled={state.submitting}>{state.issue.actionLabel}</Button>
          } />}
          {state.error && <Alert title="Couldn't send booking" description={state.error} variant="error" />}
          <Button type="submit" disabled={state.submitting}>
            {state.submitting || state.loadingAvailability ? <Spinner size="sm" /> : null}
            {state.submitting ? 'Submitting…' : state.loadingAvailability ? 'Loading availability…' : meta.isLastStep ? 'Submit' : 'Next'}
          </Button>
        </PublicFlow.Actions>
      </PublicFlow>
    </PublicLayout>
  )
}
