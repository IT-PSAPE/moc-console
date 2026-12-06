import { useCallback, useEffect, useRef, useState } from "react"
import type { ProviderCreateAttempt } from "@moc/types/streams/provider-create-attempt"
import { getErrorMessage } from "@moc/utils/get-error-message"
import { moc } from "@/lib/moc-client"
import { ProviderCreateOutcomeError } from "@/data/provider-create-attempt"
import { useProviderCreateDraft } from "./use-provider-create-draft"

type ExistingAttemptState = { scope: string; reviewError: ProviderCreateOutcomeError | null; error: string | null; isChecked: boolean }

function isReviewableAttempt(attempt: ProviderCreateAttempt, workspaceId: string): boolean {
  return attempt.workspaceId === workspaceId && attempt.provider === "youtube" && (attempt.stage === "creating" || attempt.stage === "unconfirmed")
}

export function useYouTubeProviderCreateDraft(scope: string, cause: unknown, onReset: () => void, workspaceId: string | null, checkExistingAttempt: boolean) {
  const [refresh, setRefresh] = useState(0)
  const checkKey = `${scope}:${workspaceId ?? ""}:${checkExistingAttempt}:${refresh}`
  const [existingAttempt, setExistingAttempt] = useState<ExistingAttemptState>({ scope: checkKey, reviewError: null, error: null, isChecked: false })
  const requestVersion = useRef(0)

  useEffect(() => {
    if (!checkExistingAttempt || !workspaceId) return

    let active = true
    const version = ++requestVersion.current
    void moc.streams.getUnconfirmedYouTubeCreateAttempt(workspaceId).then((attempt) => {
      if (!active || version !== requestVersion.current) return
      if (attempt && !isReviewableAttempt(attempt, workspaceId)) {
        setExistingAttempt({ scope: checkKey, reviewError: null, error: "The earlier YouTube request could not be verified. Retry this check before reviewing it.", isChecked: false })
        return
      }
      const reviewError = attempt
        ? new ProviderCreateOutcomeError(attempt.message ?? "An earlier YouTube creation is awaiting review before another request can start.", attempt, false)
        : null
      setExistingAttempt({ scope: checkKey, reviewError, error: null, isChecked: true })
    }).catch((error: unknown) => {
      if (active && version === requestVersion.current) setExistingAttempt({ scope: checkKey, reviewError: null, error: getErrorMessage(error, "An earlier YouTube request could not be checked."), isChecked: false })
    })

    return () => {
      active = false
      if (requestVersion.current === version) requestVersion.current += 1
    }
  }, [checkExistingAttempt, checkKey, workspaceId])

  const clearExistingAttempt = useCallback(() => {
    requestVersion.current += 1
    setExistingAttempt({ scope: checkKey, reviewError: null, error: null, isChecked: true })
  }, [checkKey])

  const retryPriorAttemptCheck = useCallback(() => setRefresh((value) => value + 1), [])

  const clearReview = useCallback(() => {
    onReset()
    clearExistingAttempt()
  }, [clearExistingAttempt, onReset])

  const visibleExistingAttempt = existingAttempt.scope === checkKey ? existingAttempt : { scope: checkKey, reviewError: null, error: null, isChecked: false }
  const priorReview = checkExistingAttempt ? visibleExistingAttempt.reviewError : null
  const priorCheckComplete = checkExistingAttempt && visibleExistingAttempt.isChecked
  const creation = useProviderCreateDraft(scope, cause, clearReview, priorReview, priorCheckComplete)

  return {
    ...creation,
    state: { ...creation.state, priorAttemptError: visibleExistingAttempt.error },
    actions: { ...creation.actions, retryPriorAttemptCheck },
  }
}
