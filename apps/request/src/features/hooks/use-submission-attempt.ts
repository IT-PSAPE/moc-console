import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { MocApiError } from '@moc/sdk'
import { clearAcceptedSubmissionDraft, recordSubmissionRecovery, saveSubmissionDraft } from '@/data/submission-draft-storage'
import type { StoredSubmissionDraft, SubmissionDraftKind } from '@/data/submission-draft-storage'
import type { SubmissionReceipt } from '@/data/submission-draft-envelope'

type SubmissionAttemptOptions<K extends SubmissionDraftKind, Result> = {
  kind: K
  draft: StoredSubmissionDraft<K>
  hasMeaningfulChanges: boolean
  submit: (data: StoredSubmissionDraft<K>['data'], submissionId: string) => Promise<Result>
  onFailure?: (failure: MocApiError, data: StoredSubmissionDraft<K>['data']) => void
}

export function useSubmissionAttempt<K extends SubmissionDraftKind, Result extends SubmissionReceipt & { detailsChanged?: boolean }>({ kind, draft, hasMeaningfulChanges, submit, onFailure }: SubmissionAttemptOptions<K, Result>) {
  const submissionIdRef = useRef(draft.submissionId)
  const replayRef = useRef(draft.canReplay ?? Boolean(draft.submissionId))
  const latestDraftRef = useRef(draft)
  const inFlight = useRef(false)
  const mounted = useRef(false)
  const [submitting, setSubmitting] = useState(false)
  const [canReplay, setCanReplay] = useState(() => draft.canReplay ?? Boolean(draft.submissionId))
  const [error, setError] = useState<string | null>(null)
  const [failure, setFailure] = useState<MocApiError | null>(null)
  const { step, data, recoveryReceipt } = draft

  useLayoutEffect(() => { latestDraftRef.current = draft }, [draft])
  useLayoutEffect(() => {
    mounted.current = true
    return () => { mounted.current = false }
  }, [])

  const persist = useCallback(async ({ step, data }: StoredSubmissionDraft<K>, meaningful: boolean) => {
    const saved = await saveSubmissionDraft(kind, { step, data, submissionId: submissionIdRef.current, canReplay: replayRef.current }, meaningful)
    submissionIdRef.current = saved.submissionId
    if (!meaningful) {
      replayRef.current = false
      if (mounted.current) setCanReplay(false)
    }
    return saved
  }, [kind])

  useEffect(() => {
    if (recoveryReceipt) return
    let current = true
    setFailure(null)
    setError(null)
    void persist({ step, data }, hasMeaningfulChanges).then(({ saved }) => {
      if (current && !saved && !inFlight.current) setError('Your changes in this tab could not be saved. Keep this form open and allow local or session storage before continuing.')
    })
    return () => { current = false }
  }, [data, hasMeaningfulChanges, persist, recoveryReceipt, step])

  const attempt = useCallback(async (): Promise<(Result & { submissionId?: string }) | null> => {
    if (inFlight.current || recoveryReceipt) return null
    if (!globalThis.crypto?.getRandomValues) {
      setError('Use a current browser to submit securely.')
      return null
    }
    inFlight.current = true
    setSubmitting(true)
    setError(null)
    setFailure(null)
    const previouslyReplayable = replayRef.current
    replayRef.current = true
    try {
      const { saved, submissionId } = await persist({ step, data }, true)
      if (!mounted.current) return null
      if (!saved || !submissionId) {
        replayRef.current = previouslyReplayable
        setError('Allow local or session storage in this browser, then retry. Your details are kept in this open form.')
        setSubmitting(false)
        return null
      }

      setCanReplay(true)
      const result = await submit(data, submissionId)
      if (!mounted.current) return null
      if (result.detailsChanged) {
        await recordSubmissionRecovery(kind, submissionId, { trackingCode: result.trackingCode, title: result.title })
        return mounted.current ? { ...result, submissionId } : null
      }
      await clearAcceptedSubmissionDraft(kind, { step, data, submissionId })
      return mounted.current ? result : null
    } catch (cause) {
      if (mounted.current) {
        const apiFailure = cause instanceof MocApiError ? cause : null
        const rejected = apiFailure !== null && apiFailure.status >= 400 && apiFailure.status < 500 && apiFailure.status !== 429
        if (rejected) {
          replayRef.current = false
          setCanReplay(false)
          await persist(latestDraftRef.current, true)
        } else if (apiFailure?.status === 429) {
          replayRef.current = previouslyReplayable
          setCanReplay(previouslyReplayable)
          await persist(latestDraftRef.current, true)
        }
        if (!mounted.current) return null
        setFailure(apiFailure)
        if (apiFailure && latestDraftRef.current.data === data && latestDraftRef.current.step === step) onFailure?.(apiFailure, data)
        setError(apiFailure && apiFailure.status >= 400 && apiFailure.status < 500
          ? apiFailure.message
          : 'We couldn’t confirm your submission. Retry to check whether it was received.')
        setSubmitting(false)
      }
      return null
    } finally {
      inFlight.current = false
    }
  }, [data, kind, onFailure, persist, recoveryReceipt, step, submit])

  return { state: { submitting, error, failure, canReplay }, actions: { submit: attempt } }
}
