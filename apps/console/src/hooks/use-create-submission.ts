import { useCallback, useEffect, useRef, useState } from 'react'
import { useSaveFeedback } from './use-save-feedback'
import { randomId } from '@moc/utils/random-id'

type CreateSubmissionOptions = {
  open: boolean
  canSubmit: boolean
  /** `isCurrent` turns false once the form is discarded, so a late completion can skip follow-up navigation. */
  create: (attemptId: string, isCurrent: () => boolean) => Promise<void>
  reset: () => void
  onOpenChange: (open: boolean) => void
  scope: string
  successTitle: string
  errorTitle: string
  errorMessage: string
}

export function useCreateSubmission({ open, canSubmit, create, reset, onOpenChange, scope, successTitle, errorTitle, errorMessage }: CreateSubmissionOptions) {
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [attempted, setAttempted] = useState(false)
  const lifetime = useRef({ active: true, pending: false, attemptId: randomId() })
  const previousScope = useRef(scope)

  const discard = useCallback(() => {
    lifetime.current.active = false
    lifetime.current = { active: true, pending: false, attemptId: randomId() }
    setIsSubmitting(false)
    setAttempted(false)
    reset()
  }, [reset])

  function createAttempt(): Promise<void> {
    const request = lifetime.current
    return create(request.attemptId, () => request.active)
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
    if (!open || !request.active || request.pending) return
    if (!canSubmit) {
      setAttempted(true)
      return
    }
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

  // `canSubmit` here means "the form is valid"; the submit button is only disabled while a
  // request is in flight, and an invalid attempt flips `attempted` so fields can show errors.
  return { state: { canSubmit: !isSubmitting, attempted, isSubmitting, error: feedback.state.error }, actions: { changeOpen, submit } }
}
