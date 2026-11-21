import {
  formatUtcIsoForDateTimeInput,
  formatUtcIsoInTimezone,
  parseDateTimeInputToUtcIso,
  validatedDateTimeInputToUtcIso,
} from "./zoned-date-time"

export const invalidBrowserDateTimeMessage = "This date and time doesn’t exist in your time zone. Choose another time."

export function getBrowserTimeZone(): string {
  return Intl.DateTimeFormat().resolvedOptions().timeZone
}

export function formatUtcIsoInBrowserTimeZone(iso: string | null, options?: Intl.DateTimeFormatOptions & { fallback?: string }): string {
  return formatUtcIsoInTimezone(iso, getBrowserTimeZone(), options)
}

export function formatUtcIsoForBrowserDateTimeInput(iso: string | null): string {
  return formatUtcIsoForDateTimeInput(iso, getBrowserTimeZone())
}

export function resolveBrowserDateTimeInput(value: string, original?: string | null): string | null {
  const timeZone = getBrowserTimeZone()
  if (!value) return null
  // A minute-level edit field cannot represent the original offset in a
  // repeated hour or the seconds and fractional seconds from the server.
  if (original && value === formatUtcIsoForDateTimeInput(original, timeZone)) return original
  return validatedDateTimeInputToUtcIso(value, timeZone)
}

export function requireBrowserDateTimeInput(value: string, original?: string | null): string {
  const iso = resolveBrowserDateTimeInput(value, original)
  if (!iso) throw new Error(value ? invalidBrowserDateTimeMessage : "Date and time are both required.")
  return iso
}

export function parseBrowserDateTimeInputToUtcIso(value: string): string {
  return parseDateTimeInputToUtcIso(value, getBrowserTimeZone())
}
