import { useCallback, useEffect, useRef, useState } from 'react'
import { useSaveFeedback } from './use-save-feedback'
import { randomId } from '@moc/utils/random-id'

type CreateSubmissionOptions = {
  open: boolean
  canSubmit: boolean
  create: (attemptId: string) => Promise<void>
  reset: () => void
  onOpenChange: (open: boolean) => void
  scope: string
  successTitle: string
  errorTitle: string
  errorMessage: string
}

export function useCreateSubmission({ open, canSubmit, create, reset, onOpenChange, scope, successTitle, errorTitle, errorMessage }: CreateSubmissionOptions) {
  const [isSubmitting, setIsSubmitting] = useState(false)
  const lifetime = useRef({ active: true, pending: false, attemptId: randomId() })
  const previousScope = useRef(scope)

  const discard = useCallback(() => {
    lifetime.current.active = false
    lifetime.current = { active: true, pending: false, attemptId: randomId() }
    setIsSubmitting(false)
    reset()
  }, [reset])

  function createAttempt(): Promise<void> {
    return create(lifetime.current.attemptId)
  }

  const feedback = useSaveFeedback({ save: createAttempt, discard, scope: `${scope}:${open}`, successTitle, errorTitle, errorMessage })
  const { save, discard: discardWithFeedback } = feedback.actions

  useEffect(() => {
    if (!open || previousScope.current !== scope) discardWithFeedback()
    previousScope.current = scope
  }, [discardWithFeedback, open, scope])

  useEffect(() => {
    lifetime.current.active = true
    return () => { lifetime.current.active = false }
  }, [])

  function changeOpen(nextOpen: boolean): void {
    if (!nextOpen) discardWithFeedback()
    onOpenChange(nextOpen)
  }

  async function submit(): Promise<void> {
    const request = lifetime.current
    if (!open || !canSubmit || !request.active || request.pending) return
    request.pending = true
    setIsSubmitting(true)
    const saved = await save()
    if (!request.active) return
    request.pending = false
    setIsSubmitting(false)
    if (saved) {
      discardWithFeedback()
      onOpenChange(false)
    }
  }

  return { state: { canSubmit: canSubmit && !isSubmitting, isSubmitting, error: feedback.state.error }, actions: { changeOpen, submit } }
}
