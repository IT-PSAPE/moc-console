import { useEffect, useState } from 'react'
import type { SaveStatusValue } from '@moc/ui/components/feedback/save-status'

const SAVED_VISIBLE_MS = 2000

/** Maps an autosave's in-flight and failed flags to a status; "saved" lingers briefly after a clean finish. */
export function useSaveStatus(isSaving: boolean, hasError: boolean): SaveStatusValue {
  const [phase, setPhase] = useState({ wasSaving: false, savedVisible: false })

  if (phase.wasSaving !== isSaving) setPhase({ wasSaving: isSaving, savedVisible: phase.wasSaving && !isSaving && !hasError })

  useEffect(() => {
    if (!phase.savedVisible) return
    const timer = setTimeout(() => setPhase(current => ({ ...current, savedVisible: false })), SAVED_VISIBLE_MS)
    return () => clearTimeout(timer)
  }, [phase.savedVisible])

  if (hasError) return 'error'
  if (isSaving) return 'saving'
  return phase.savedVisible ? 'saved' : 'idle'
}
