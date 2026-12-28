import { useNavigate } from 'react-router-dom'
import { Button } from '@moc/ui/components/controls/button'
import { Alert } from '@moc/ui/components/feedback/alert'
import { Spinner } from '@moc/ui/components/feedback/spinner'
import { PublicLayout } from '@/features/components/public-layout'
import { BookingDetails } from '@/features/components/booking-details'
import { BookingEquipmentPicker } from '@/features/components/booking-equipment-picker'
import { BookingReview } from '@/features/components/booking-review'
import { useBookingForm } from '@/features/hooks/use-booking-form'
import { useSubmissionConfirmation } from '@/features/hooks/use-submission-confirmation'
import { routes } from '@/screens/console-routes'
import { StepIndicatorBar } from '@/features/components/step-indicator-bar';
import { FlowHeader } from '@/features/components/flow-header'
import { PublicFlow } from '@/features/components/public-flow'
import { StepErrorSummary } from '@/features/components/step-error-summary'
import type { FormEvent } from 'react'

const stepLabels = ['Equipment request details', 'Requested equipment', 'Review equipment request']

export function BookingScreen() {
  const navigate = useNavigate()
  const { state, actions } = useBookingForm()
  const submitAndConfirm = useSubmissionConfirmation('booking', state, actions.submit)
  const isLastStep = state.step === 3

  async function handleNext() {
    if (!actions.validateCurrentStep()) return

    if (isLastStep) {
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

  function handleOtherEquipmentChange(text: string) {
    actions.setField('otherEquipment', text)
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    void handleNext()
  }

  if (state.recoveryReceipt) return null

  return (
    <PublicLayout className="py-8 portrait:py-6">
      <FlowHeader title="Request equipment" description="The equipment team allocates specific items based on availability." onBack={handleBack} />

      <PublicFlow.Narrow as="form" noValidate onSubmit={handleSubmit}>
        <PublicFlow.Progress>
          <StepIndicatorBar currentStep={state.step} totalSteps={3} />
        </PublicFlow.Progress>

        <StepErrorSummary errors={state.validationErrors} />

        <PublicFlow.Step step={state.step} aria-label={stepLabels[state.step - 1]}>
          {state.step === 1 && <BookingDetails data={state.data} onChange={actions.setField} onCheckedOutAtPartsChange={actions.setCheckedOutAtParts} onExpectedReturnAtPartsChange={actions.setExpectedReturnAtParts} errors={state.validationErrors} orderError={state.orderError} />}
          {state.step === 2 && (
          <BookingEquipmentPicker
            selected={state.data.requestedEquipment}
            quantities={state.data.requestedEquipmentQuantities}
            kits={state.kits}
            kitsError={state.kitsError}
            retryKits={actions.retryKits}
            onApplyKit={actions.applyKit}
            onQuantityChange={actions.changeEquipmentQuantity}
            otherEquipment={state.data.otherEquipment}
            onOtherChange={handleOtherEquipmentChange}
            errors={state.validationErrors}
          />
          )}
          {state.step === 3 && <BookingReview data={state.data} checkoutLabel={state.checkoutLabel} expectedReturnLabel={state.expectedReturnLabel} />}
        </PublicFlow.Step>
        <PublicFlow.Actions>
          {state.error && <Alert title="Couldn't send booking" description={state.error} variant="error" />}
          <Button type="submit" disabled={state.submitting}>
            {state.submitting ? <Spinner size="sm" /> : null}
            {state.submitting ? 'Submitting…' : isLastStep ? 'Submit' : 'Next'}
          </Button>
        </PublicFlow.Actions>
      </PublicFlow.Narrow>
    </PublicLayout>
  )
}
