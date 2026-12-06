import { useState } from "react"
import { combineDateTime, type DateTimeFieldsDraftValue } from "@moc/ui/hooks/use-date-time-fields"
import { formatUtcIsoForBrowserDateTimeInput, invalidBrowserDateTimeMessage, resolveBrowserDateTimeInput } from "@moc/utils/browser-date-time"
import { isDateOnly } from "@moc/utils/date-format"

type CivilDateTimeDraftOptions = {
  scope: string
  value: string | null
  original: string | null
  dateId: string
  timeId: string
  onChange: (value: string | null) => void
  required?: boolean
}

type InvalidDraft = {
  scope: string
  parts: DateTimeFieldsDraftValue
  errorText: string
  focusId: string
}

export function useCivilDateTimeDraft({ scope, value, original, dateId, timeId, onChange, required }: CivilDateTimeDraftOptions) {
  const [invalidDraft, setInvalidDraft] = useState<InvalidDraft | null>(null)
  if (invalidDraft && invalidDraft.scope !== scope) setInvalidDraft(null)
  const draft = invalidDraft?.scope === scope ? invalidDraft : null
  const originalDateOnly = original && isDateOnly(original) ? original : null

  function changeDraft(parts: DateTimeFieldsDraftValue): void {
    if (parts.date === originalDateOnly && !parts.time) {
      setInvalidDraft(null)
      onChange(originalDateOnly)
      return
    }
    const civil = combineDateTime(parts.date, parts.time)
    if (!civil) {
      if (required || parts.date || parts.time) {
        const errorText = required ? "Date and time are both required." : "Choose both date and time, or clear both."
        setInvalidDraft({ scope, parts, errorText, focusId: parts.date ? timeId : dateId })
        return
      }
      setInvalidDraft(null)
      onChange(null)
      return
    }

    const instant = resolveBrowserDateTimeInput(civil, originalDateOnly ? null : original)
    if (!instant) {
      setInvalidDraft({ scope, parts, errorText: invalidBrowserDateTimeMessage, focusId: timeId })
      return
    }
    setInvalidDraft(null)
    onChange(instant)
  }

  function validate(): void {
    if (!draft) return
    document.getElementById(draft.focusId)?.focus()
    throw new Error(draft.errorText)
  }

  function reset(): void {
    setInvalidDraft(null)
  }

  return {
    field: { value: value && isDateOnly(value) ? value : formatUtcIsoForBrowserDateTimeInput(value || null), draftValue: draft?.parts, onDraftChange: changeDraft, errorText: draft?.errorText },
    isInvalid: draft !== null,
    validate,
    reset,
  }
}

export type CivilDateTimeField = ReturnType<typeof useCivilDateTimeDraft>["field"]
