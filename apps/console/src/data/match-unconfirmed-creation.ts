import type { ProviderCreateAttempt } from "@moc/types/streams/provider-create-attempt"

// Covers the 60-second proxy limit and clock differences between the database and the provider.
const MATCH_MARGIN_MS = 2 * 60_000
// A request that hung before it reported back; older items with the same title belong to other creations.
const REQUEST_LOOKBACK_MS = 15 * 60_000

export type CreationCandidate = { id: string; title: string; createdAt: string | undefined }

/**
 * Finds the provider item an unconfirmed creation most likely made: same
 * title, added around its last request. Returns the one closest to the attempt's
 * last change, or null when nothing fits.
 */
export function matchUnconfirmedCreation(candidates: CreationCandidate[], attempt: ProviderCreateAttempt, title: string): string | null {
  const startedAt = Date.parse(attempt.createdAt ?? "")
  const changedAt = Date.parse(attempt.updatedAt ?? "")
  if (Number.isNaN(startedAt) || Number.isNaN(changedAt)) return null
  const earliest = Math.max(startedAt, changedAt - REQUEST_LOOKBACK_MS) - MATCH_MARGIN_MS
  const wanted = title.trim()
  let best: { id: string; distance: number } | null = null
  for (const candidate of candidates) {
    const addedAt = Date.parse(candidate.createdAt ?? "")
    if (candidate.title.trim() !== wanted || Number.isNaN(addedAt)) continue
    if (addedAt < earliest || addedAt > changedAt + MATCH_MARGIN_MS) continue
    const distance = Math.abs(addedAt - changedAt)
    if (!best || distance < best.distance) best = { id: candidate.id, distance }
  }
  return best?.id ?? null
}
