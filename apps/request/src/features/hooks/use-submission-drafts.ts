import { useCallback, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { clearSubmissionDraft, loadSubmissionDraft } from '@/data/submission-draft-storage'
import { routes, submissionDraftRoutes } from '@/screens/console-routes'
import { getSubmissionRecoveryState } from './use-submission-confirmation'
import type { SubmissionDraftKind } from '@/data/submission-draft-storage'

export type SubmissionDraftSummary = {
  kind: SubmissionDraftKind
  title: string
  description: string
  canReviewEarlierSubmission: boolean
}

const submissionDrafts: Omit<SubmissionDraftSummary, 'canReviewEarlierSubmission'>[] = [
  { kind: 'request', title: 'Request draft', description: 'Continue your unfinished request.' },
  { kind: 'booking', title: 'Equipment request draft', description: 'Continue your unfinished equipment request.' },
  { kind: 'venue', title: 'Venue booking draft', description: 'Continue your unfinished venue booking.' },
]

function getAvailableDrafts(): SubmissionDraftSummary[] {
  return submissionDrafts.flatMap((summary) => {
    const draft = loadSubmissionDraft(summary.kind)
    if (!draft) return []
    const canReviewEarlierSubmission = Boolean(draft.recoveryReceipt)
    const description = canReviewEarlierSubmission ? 'Revised details saved.' : summary.description
    return [{ ...summary, description, canReviewEarlierSubmission }]
  })
}

export function useSubmissionDrafts() {
  const navigate = useNavigate()
  const [drafts, setDrafts] = useState<SubmissionDraftSummary[]>(getAvailableDrafts)
  const [discardKind, setDiscardKind] = useState<SubmissionDraftKind | null>(null)

  function openDraft(kind: SubmissionDraftKind): void {
    const draft = loadSubmissionDraft(kind)
    const recovery = draft && getSubmissionRecoveryState(kind, draft)
    if (recovery) {
      void navigate(routes.publicConfirmation, { state: recovery })
    } else {
      void navigate(submissionDraftRoutes[kind])
    }
  }

  const requestDiscard = useCallback((kind: SubmissionDraftKind) => {
    setDiscardKind(kind)
  }, [])

  const setDiscardOpen = useCallback((open: boolean) => {
    if (!open) setDiscardKind(null)
  }, [])

  const confirmDiscard = useCallback(() => {
    if (!discardKind) return

    void clearSubmissionDraft(discardKind).then(() => {
      setDrafts(getAvailableDrafts())
      setDiscardKind(null)
    })
  }, [discardKind])

  return {
    state: { drafts, isDiscardOpen: discardKind !== null },
    actions: { openDraft, requestDiscard, setDiscardOpen, confirmDiscard },
  }
}
