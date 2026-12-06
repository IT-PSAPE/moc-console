import { useLayoutEffect, useRef, type RefObject } from 'react'

export function useEditConflictFocus(conflictCount: number, focusOnResolved?: RefObject<HTMLElement | null>) {
  const panel = useRef<HTMLElement>(null)
  const focusedChoice = useRef<HTMLButtonElement | null>(null)

  useLayoutEffect(() => {
    const source = focusedChoice.current
    if (!source || source.isConnected) return
    focusedChoice.current = null
    queueMicrotask(() => {
      const doc = source.ownerDocument
      // The focused choice disappeared. Leave focus alone if it already moved elsewhere.
      if (doc.activeElement !== doc.body) return
      const nextChoice = panel.current?.querySelector<HTMLButtonElement>('button:enabled')
      const target = nextChoice ?? focusOnResolved?.current
      if (target?.isConnected) target.focus()
    })
  }, [conflictCount, focusOnResolved])

  function rememberFocus(button: HTMLButtonElement): void {
    focusedChoice.current = button.ownerDocument.activeElement === button ? button : null
  }

  return { panel, rememberFocus }
}
