import { useRef, useState } from "react"
import { useLocation, useNavigate } from "react-router-dom"
import { routes, submissionDraftRoutes } from "@/screens/console-routes"
import { buildTrackingShareData } from "@/features/tracking-submission"
import { loadSubmissionDraft, startAnotherSubmissionDraft } from "@/data/submission-draft-storage"
import type { SubmissionConfirmationState } from "@/features/hooks/use-submission-confirmation"
import { usePublicRouteHeading } from "@/features/hooks/use-public-route-heading"

const typeLabels: Record<SubmissionConfirmationState["kind"], string> = {
  request: "Request",
  booking: "Equipment request",
  venue: "Venue Booking",
}

type ShareFeedback = { attempt: number; outcome: "success" | "error"; message: string }

export function useConfirmation() {
  const location = useLocation()
  const navigate = useNavigate()
  const confirmation = location.state as SubmissionConfirmationState | null
  const trackingCode = confirmation?.trackingCode
  const headingRef = usePublicRouteHeading(trackingCode ? 'Submission received' : null)
  const [shareFeedback, setShareFeedback] = useState<ShareFeedback | null>(null)
  const shareAttempt = useRef(0)
  const [startingAnother, setStartingAnother] = useState(false)
  const [draftError, setDraftError] = useState<string | null>(null)
  const [canStartAnother] = useState(() => {
    if (!confirmation?.detailsChanged || !confirmation.submissionId) return false
    const draft = loadSubmissionDraft(confirmation.kind)
    return Boolean(draft?.recoveryReceipt && draft.submissionId === confirmation.submissionId)
  })

  function backToHome() {
    navigate(routes.publicHome)
  }

  function viewSubmittedRecord(): void {
    if (trackingCode) void navigate(routes.publicTrack, { state: { trackingCode } })
  }

  async function startAnother(): Promise<void> {
    if (!confirmation?.submissionId || startingAnother) return
    setStartingAnother(true)
    setDraftError(null)
    const started = await startAnotherSubmissionDraft(confirmation.kind, confirmation.submissionId).catch(() => false)
    if (!headingRef.current) return
    setStartingAnother(false)
    if (started) void navigate(submissionDraftRoutes[confirmation.kind], { replace: true })
    else setDraftError("The new draft couldn’t be started. Open your draft from Home and try again.")
  }

  function startShareAction(): number {
    setShareFeedback(null)
    return ++shareAttempt.current
  }

  function finishShareAction(attempt: number, outcome: ShareFeedback["outcome"], message: string): void {
    if (attempt === shareAttempt.current) setShareFeedback({ attempt, outcome, message })
  }

  async function copyToClipboard(text: string, attempt: number, success: string, failure: string): Promise<void> {
    if (attempt !== shareAttempt.current) return
    try {
      await navigator.clipboard.writeText(text)
      finishShareAction(attempt, "success", success)
    } catch {
      finishShareAction(attempt, "error", failure)
    }
  }

  async function copy(): Promise<void> {
    if (!trackingCode) return
    await copyToClipboard(trackingCode, startShareAction(), "Tracking code copied.", "Your browser could not copy the tracking code. Select it and copy it manually.")
  }

  async function share(): Promise<void> {
    if (!trackingCode) return
    const attempt = startShareAction()
    const shareData = buildTrackingShareData(trackingCode, window.location.origin)
    if (navigator.share) {
      try {
        await navigator.share(shareData)
        finishShareAction(attempt, "success", "Tracking details shared.")
        return
      } catch (error) {
        if (error instanceof DOMException && error.name === "AbortError") return
      }
    }
    await copyToClipboard(shareData.text, attempt, "Tracking details copied to clipboard.", "Your browser could not share these details. Copy the tracking code manually instead.")
  }

  return {
    state: { confirmation, shareFeedback, canStartAnother, startingAnother, draftError },
    actions: { backToHome, copy, share, viewSubmittedRecord, startAnother },
    meta: { typeLabel: confirmation ? typeLabels[confirmation.kind] : "" },
    headingRef,
  }
}
