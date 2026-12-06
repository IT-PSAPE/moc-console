import { useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import type { StoredSubmissionDraft, SubmissionDraftKind, SubmissionReceipt } from '@/data/submission-draft-envelope'
import { routes } from '@/screens/console-routes'

type SubmissionOutcome = SubmissionReceipt & { detailsChanged?: boolean; submissionId?: string }

export type SubmissionConfirmationState = SubmissionOutcome & { kind: SubmissionDraftKind }
type RecoveryDraft = Pick<StoredSubmissionDraft<SubmissionDraftKind>, 'recoveryReceipt' | 'submissionId'>

export function getSubmissionRecoveryState(kind: SubmissionDraftKind, { recoveryReceipt, submissionId }: RecoveryDraft): SubmissionConfirmationState | null {
  if (!recoveryReceipt || !submissionId) return null
  return { kind, ...recoveryReceipt, submissionId, detailsChanged: true }
}

export function useSubmissionConfirmation(kind: SubmissionDraftKind, { recoveryReceipt, submissionId }: RecoveryDraft, submit: () => Promise<SubmissionOutcome | null>) {
  const navigate = useNavigate()

  useEffect(() => {
    const state = getSubmissionRecoveryState(kind, { recoveryReceipt, submissionId })
    if (state) navigate(routes.publicConfirmation, { replace: true, state })
  }, [kind, navigate, recoveryReceipt, submissionId])

  async function submitAndConfirm(): Promise<void> {
    const result = await submit()
    if (!result) return
    const { trackingCode, title, detailsChanged, submissionId } = result
    const state: SubmissionConfirmationState = { kind, trackingCode, title, detailsChanged, submissionId }
    navigate(routes.publicConfirmation, { state })
  }

  return submitAndConfirm
}
