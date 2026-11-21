/** Orders ISO dates or timestamps in the given direction, always placing missing or invalid dates last. */
export function compareDueDates(left: string | null | undefined, right: string | null | undefined, direction: 1 | -1): number {
  const leftTime = left ? Date.parse(left) : Number.NaN
  const rightTime = right ? Date.parse(right) : Number.NaN
  const leftMissing = !Number.isFinite(leftTime)
  const rightMissing = !Number.isFinite(rightTime)
  if (leftMissing || rightMissing) return Number(leftMissing) - Number(rightMissing)
  return direction * (leftTime - rightTime)
}
