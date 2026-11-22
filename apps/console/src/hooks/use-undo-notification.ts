import { useCallback } from 'react'
import { useFeedback } from '@moc/ui/components/feedback/feedback-provider'

const UNDO_WINDOW_MS = 8000

// Open Undo notifications keyed by the record they act on, so removing that record can close them.
const openUndos = new Map<string, () => void>()

/** Closes the Undo notification for a record, for example once the record is deleted. */
export function dismissUndoFor(recordKey: string): void {
  openUndos.get(recordKey)?.()
}

/** Shows a short-lived notification with an Undo action that closes itself once used. Returns a function that dismisses it early. */
export function useUndoNotification() {
  const { notify, dismissNotification } = useFeedback()

  return useCallback((title: string, onUndo: () => void, description?: string, recordKey?: string): (() => void) => {
    let id = ''
    function dismiss(): void {
      dismissNotification(id)
      if (recordKey && openUndos.get(recordKey) === dismiss) openUndos.delete(recordKey)
    }
    function undo(): void {
      dismiss()
      onUndo()
    }
    id = notify({ title, description, action: { label: 'Undo', onClick: undo } })
    if (recordKey) {
      openUndos.get(recordKey)?.()
      openUndos.set(recordKey, dismiss)
    }
    setTimeout(dismiss, UNDO_WINDOW_MS)
    return dismiss
  }, [dismissNotification, notify])
}
