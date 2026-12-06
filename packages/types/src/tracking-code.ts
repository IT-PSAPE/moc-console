const trackingCodePattern = /^(REQ|BKG|VEN)-(?:[A-F0-9]{6}|[A-F0-9]{12})$/

export function isValidTrackingCode(value: unknown): value is string {
  return typeof value === "string" && trackingCodePattern.test(value)
}

export function isRequestTrackingQuery(value: string): boolean {
  return value.trimStart().toUpperCase().startsWith("REQ-")
}

export function normalizeRequestTrackingCode(value: string): string | null {
  const code = value.trim().toUpperCase()
  return isRequestTrackingQuery(code) && isValidTrackingCode(code) ? code : null
}
