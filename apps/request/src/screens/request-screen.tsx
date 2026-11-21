import { useNavigate } from 'react-router-dom'
import { Button } from '@moc/ui/components/controls/button'
import { Alert } from '@moc/ui/components/feedback/alert'
import { Spinner } from '@moc/ui/components/feedback/spinner'
import { PublicLayout } from '@/features/components/public-layout'
import { RequestBasicInfo } from '@/features/components/request-basic-info'
import { RequestDetails } from '@/features/components/request-details'
import { RequestFlow } from '@/features/components/request-flow'
import { RequestReview } from '@/features/components/request-review'
import { useRequestForm } from '@/features/hooks/use-request-form'
import { useSubmissionConfirmation } from '@/features/hooks/use-submission-confirmation'
import { routes } from '@/screens/console-routes'
import { StepIndicatorBar } from '@/features/components/step-indicator-bar';
import { FlowHeader } from '@/features/components/flow-header'
import { PublicFlow } from '@/features/components/public-flow'
import { StepErrorSummary } from '@/features/components/step-error-summary'
import type { FormEvent } from 'react'

const stepLabels = ['Request basics', 'Request details', 'Flow of events', 'Review request']

export function RequestScreen() {
  const navigate = useNavigate()
  const { state, actions, meta, categoryOptions } = useRequestForm()
  const submitAndConfirm = useSubmissionConfirmation('request', state, actions.submit)
  const categoryAvailability = categoryOptions.state.categoryAvailability

  async function handleNext() {
    if (state.submitting || !state.canContinue) return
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
    <PublicLayout className="py-12 portrait:py-8">
      <FlowHeader title="New request" onBack={handleBack} />

      <PublicFlow.Narrow as="form" noValidate onSubmit={handleSubmit}>
        <PublicFlow.Progress>
          <StepIndicatorBar currentStep={state.step} totalSteps={meta.totalSteps} />
        </PublicFlow.Progress>

        <StepErrorSummary errors={state.validationErrors} />

        <PublicFlow.Step step={state.step} aria-label={stepLabels[state.step - 1]}>
          {state.step === 1 && <RequestBasicInfo data={state.data} categories={categoryOptions.state.categories} categoryUnavailable={categoryAvailability.unavailable} categoryPlaceholder={categoryAvailability.placeholder} onChange={actions.setField} onDueDatePartsChange={actions.setDueDateParts} errors={state.validationErrors} />}
          {state.step === 2 && <RequestDetails data={state.data} onChange={actions.setField} errors={state.validationErrors} />}
          {state.step === 3 && <RequestFlow data={state.data} onChange={actions.setField} errors={state.validationErrors} />}
          {meta.isLastStep && <RequestReview data={state.data} categoryName={state.categoryName} dueDateLabel={state.dueDateLabel} />}
        </PublicFlow.Step>

        {categoryOptions.state.error && <Alert title="Request categories unavailable" description="Your details are saved. Check your connection and try again." variant="error" action={<Button type="button" variant="secondary" size="sm" onClick={categoryOptions.actions.retry}>Retry</Button>} />}
        {!categoryOptions.state.loading && !categoryOptions.state.error && categoryOptions.state.categories.length === 0 && <Alert title="No request categories are available" description="Ask a workspace manager to add request categories, then reload this page." variant="warning" style="filled" />}

        <PublicFlow.Actions>
          {state.categoryIssue && <Alert title="Request category unavailable" description={state.categoryIssue} variant="error" action={<Button type="button" variant="secondary" size="sm" onClick={actions.recoverCategory}>Choose another category</Button>} />}
          {state.error && <Alert title="Submission failed" description={state.error} variant="error" />}
          <Button type="submit" disabled={state.submitting || !state.canContinue} className="rounded-full">
            {state.submitting || state.loadingCategories ? <Spinner size="sm" /> : null}
            {state.submitting ? 'Submitting…' : state.loadingCategories ? 'Loading options…' : meta.isLastStep ? 'Submit' : 'Next'}
          </Button>
        </PublicFlow.Actions>
      </PublicFlow.Narrow>
    </PublicLayout>
  )
}
