function timestampNanoseconds(timestamp: string): bigint | undefined {
  const match = timestamp.match(/^(\d{4}-\d{2}-\d{2})[ T](\d{2}:\d{2}:\d{2})(?:\.(\d+))?(Z|[+-]\d{2}(?::?\d{2})?)$/i)
  if (!match) return undefined
  const zone = match[4].toUpperCase()
  const offset = zone.length === 3 ? `${zone}:00` : zone
  const milliseconds = Date.parse(`${match[1]}T${match[2]}.000${offset}`)
  if (!Number.isFinite(milliseconds)) return undefined
  return BigInt(milliseconds) * 1_000_000n + BigInt((match[3] ?? '').slice(0, 9).padEnd(9, '0'))
}

/** Compare serialized timestamps at full precision, including PostgreSQL microseconds. */
export function compareTimestamps(candidate: string, current: string): number | undefined {
  const candidateTimestamp = timestampNanoseconds(candidate)
  const currentTimestamp = timestampNanoseconds(current)
  if (candidateTimestamp === undefined || currentTimestamp === undefined) return undefined
  return candidateTimestamp > currentTimestamp ? 1 : candidateTimestamp < currentTimestamp ? -1 : 0
}
