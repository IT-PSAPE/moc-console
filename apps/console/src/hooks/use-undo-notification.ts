import { useCallback } from 'react'
import { useFeedback } from '@moc/ui/components/feedback/feedback-provider'

const UNDO_WINDOW_MS = 8000

/** Shows a short-lived notification with an Undo action that closes itself once used. */
export function useUndoNotification() {
  const { notify, dismissNotification } = useFeedback()

  return useCallback((title: string, onUndo: () => void): void => {
    let id = ''
    function undo(): void {
      dismissNotification(id)
      onUndo()
    }
    id = notify({ title, action: { label: 'Undo', onClick: undo } })
    setTimeout(() => dismissNotification(id), UNDO_WINDOW_MS)
  }, [dismissNotification, notify])
}
