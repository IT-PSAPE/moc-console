import { useEffect, useRef, useState } from 'react'
import { acknowledgeProviderCreateAttempt, createProviderCreateAttempt, ProviderCreateOutcomeError } from '@/data/provider-create-attempt'
import { useExclusiveTask } from '@/hooks/use-exclusive-task'
import { useSaveFeedback } from '@/hooks/use-save-feedback'

export function useProviderCreateDraft(scope: string, cause: unknown, onReset: () => void, fallbackReview: ProviderCreateOutcomeError | null = null, fallbackChecked = false) {
  const attempt = useRef(createProviderCreateAttempt())
  const [remembered, setRemembered] = useState<{ scope: string; error: ProviderCreateOutcomeError } | null>(null)
  const operation = useExclusiveTask(scope)
  const currentCause = cause instanceof ProviderCreateOutcomeError ? cause : null
  if (currentCause && remembered?.error !== currentCause) setRemembered({ scope, error: currentCause })
  const hasConfirmedNoReview = fallbackChecked && !fallbackReview && !currentCause
  const rememberedReview = !hasConfirmedNoReview && remembered?.scope === scope ? remembered.error : null
  const review = currentCause ?? rememberedReview ?? fallbackReview
  if (hasConfirmedNoReview && remembered?.scope === scope) setRemembered(null)
  const feedback = useSaveFeedback({ save: resetReviewedAttempt, discard: onReset, scope, errorTitle: "Couldn't start a new request", errorMessage: 'Review the existing provider outcome and try again.' })
  useEffect(() => { attempt.current = createProviderCreateAttempt() }, [scope])
  function retainReview(): void {
    if (attempt.current.stage === 'creating' || attempt.current.stage === 'unconfirmed') {
      const error = new ProviderCreateOutcomeError(attempt.current.message ?? 'The provider outcome needs review before starting another creation.', attempt.current, false)
      setRemembered({ scope, error })
    }
  }

  async function resetReviewedAttempt(error: ProviderCreateOutcomeError, signal: AbortSignal): Promise<void> {
    await error.resetAfterReview()
    signal.throwIfAborted()
    setRemembered(null)
    onReset()
  }
  async function resetAfterReview(): Promise<void> {
    if (!review) return
    await operation.actions.run(signal => feedback.actions.save(review, signal))
  }
  async function complete(): Promise<void> {
    const submitted = attempt.current
    if (submitted.stage !== 'complete') return
    setRemembered(null)
    try {
      await acknowledgeProviderCreateAttempt(submitted)
      if (attempt.current === submitted) attempt.current = createProviderCreateAttempt()
    } catch { /* A durable creation stays successful; its receipt remains available on reopening. */ }
  }

  return {
    attempt,
    state: { isReviewing: operation.state.isPending, error: feedback.state.error, reviewError: review ? { title: review.reviewTitle, description: review.message, reviewHref: review.reviewHref } : null },
    actions: { complete, resetAfterReview, retainReview },
    meta: {
      blocksSubmit: Boolean(review && !review.retryable),
      reviewHref: review?.reviewHref,
      reviewScope: review ? { id: review.attempt.id, provider: review.attempt.provider, workspaceId: review.attempt.workspaceId, generation: review.attempt.generation } : null,
      canReset: Boolean(review),
    },
  }
}
