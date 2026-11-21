import { compareTimestamps } from '@moc/utils/compare-timestamps'

function entityTimestamp(value: unknown): string | undefined {
  if (value === null || typeof value !== 'object') return undefined
  const timestamp = (value as { updatedAt?: unknown }).updatedAt
  if (typeof timestamp !== 'string') return undefined
  return timestamp
}

/** Compare server versions without truncating PostgreSQL's sub-millisecond precision. */
export function compareEntityVersions(candidate: unknown, current: unknown): number {
  const candidateTimestamp = entityTimestamp(candidate)
  const currentTimestamp = entityTimestamp(current)
  if (candidateTimestamp === undefined || currentTimestamp === undefined) return 0
  return compareTimestamps(candidateTimestamp, currentTimestamp) ?? 0
}

/** A cached missing entity remains authoritative for its stable ID. */
export function reconcileEntityData<T>(current: T | null | undefined, candidate: T | null): T | null {
  if (current === null || (candidate !== null && compareEntityVersions(candidate, current) < 0)) return current ?? null
  return candidate
}
