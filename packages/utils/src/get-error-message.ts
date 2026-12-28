function normalizeMessage(value: string | null | undefined): string | null {
  const message = value?.trim()
  return message ? message : null
}

/** The browser's own wording, as opposed to a message we wrote. */
function isTechnicalMessage(message: string): boolean {
  return /Cannot (read|set) propert|is not (a function|iterable|an object)|\b(undefined|null)\b|failed to fetch|load failed|networkerror/i.test(message)
}

function getObjectMessage(error: Record<string, unknown>): string | null {
  const keys = ["message", "error", "details", "hint"] as const

  for (const key of keys) {
    const value = error[key]
    if (typeof value === "string") {
      const message = normalizeMessage(value)
      if (message) {
        return message
      }
    }
  }

  return null
}

export function getErrorMessage(error: unknown, fallback: string): string {
  // A fault in the code or a dropped connection: its text means nothing to a person.
  if (error instanceof ReferenceError || error instanceof SyntaxError || (error instanceof TypeError && isTechnicalMessage(error.message))) return fallback

  if (error instanceof Error) {
    return normalizeMessage(error.message) ?? fallback
  }

  if (typeof error === "string") {
    return normalizeMessage(error) ?? fallback
  }

  if (error && typeof error === "object") {
    return getObjectMessage(error as Record<string, unknown>) ?? fallback
  }

  return fallback
}
