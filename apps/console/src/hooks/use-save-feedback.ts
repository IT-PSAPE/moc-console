import { useFeedback } from "@moc/ui/components/feedback/feedback-provider"
import { getErrorMessage } from "@moc/utils/get-error-message"
import { useCallback, useEffect, useMemo, useRef, useState } from "react"

type SaveFeedbackOptions<Args extends unknown[]> = {
  save: (...args: Args) => Promise<unknown>
  discard: () => void
  scope: string
  successTitle?: string
  errorTitle: string
  errorMessage: string
}

type SaveFeedbackError = { title: string; description: string; reviewHref?: string }

function errorFeedback(cause: unknown): { title: string; reviewHref?: string } | null {
  if (!(cause instanceof Error) || !("feedback" in cause)) return null
  const value = cause.feedback
  if (!value || typeof value !== "object" || !("title" in value) || typeof value.title !== "string") return null
  return { title: value.title, ...("reviewHref" in value && typeof value.reviewHref === "string" ? { reviewHref: value.reviewHref } : {}) }
}

export function useSaveFeedback<Args extends unknown[]>({ save, discard, scope, successTitle, errorTitle, errorMessage }: SaveFeedbackOptions<Args>) {
  const { toast } = useFeedback()
  const errorScope = useMemo(() => Symbol(scope), [scope])
  const [failure, setFailure] = useState<{ scope: symbol; error: SaveFeedbackError; cause: unknown } | null>(null)
  const feedbackScope = useRef({ active: true, version: 0 })

  useEffect(() => {
    const lifetime = { active: true, version: 0 }
    feedbackScope.current = lifetime
    return () => {
      lifetime.active = false
    }
  }, [scope])

  const saveWithFeedback = useCallback(async (...args: Args) => {
    const lifetime = feedbackScope.current
    const version = lifetime.version
    setFailure(null)
    try {
      await save(...args)
      if (!lifetime.active || lifetime.version !== version) return false
      if (successTitle) toast({ title: successTitle, variant: "success" })
      return true
    } catch (error) {
      if (lifetime.active && lifetime.version === version) {
        const metadata = errorFeedback(error)
        setFailure({ scope: errorScope, cause: error, error: { title: errorTitle, ...metadata, description: getErrorMessage(error, errorMessage) } })
      }
      return false
    }
  }, [errorMessage, errorScope, errorTitle, save, successTitle, toast])

  const clear = useCallback(() => {
    feedbackScope.current.version += 1
    setFailure(null)
  }, [])

  const discardWithFeedback = useCallback(() => {
    clear()
    discard()
  }, [clear, discard])

  return { state: { error: failure?.scope === errorScope ? failure.error : null, cause: failure?.scope === errorScope ? failure.cause : null }, actions: { save: saveWithFeedback, discard: discardWithFeedback, clear } }
}
