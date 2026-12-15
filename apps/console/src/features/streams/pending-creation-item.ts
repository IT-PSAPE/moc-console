import type { ProviderCreateAttempt } from "@moc/types/streams/provider-create-attempt"
import { isCreationInProgress, pendingCreationDetails } from "@/data/provider-create-draft"

export type PendingCreationProvider = "youtube" | "zoom"

export type PendingCreationItem = {
  id: string
  attempt: ProviderCreateAttempt
  provider: PendingCreationProvider
  title: string
  startsAt: string | null
  startedBy: string | null
  message: string | null
  isInProgress: boolean
  canRetry: boolean
}

export const pendingCreationNoun: Record<PendingCreationProvider, string> = { youtube: "stream", zoom: "meeting" }

function toItem(attempt: ProviderCreateAttempt, userId: string | null, now: number): PendingCreationItem | null {
  if (!attempt.provider) return null
  const details = pendingCreationDetails(attempt)
  const startedByOther = attempt.createdBy !== null && attempt.createdBy !== userId
  return {
    id: attempt.id,
    attempt,
    provider: attempt.provider,
    title: details.title,
    startsAt: details.startsAt,
    startedBy: startedByOther ? attempt.createdByName : null,
    message: attempt.message,
    isInProgress: isCreationInProgress(attempt, now),
    canRetry: details.canRetry,
  }
}

/** Rows for the Streams page: saved creations, with who started each one unless it is the viewer. */
export function toPendingCreationItems(attempts: ProviderCreateAttempt[], userId: string | null, now: number): PendingCreationItem[] {
  return attempts.flatMap((attempt) => toItem(attempt, userId, now) ?? [])
}
