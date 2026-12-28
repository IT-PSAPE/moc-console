import { useCallback, useLayoutEffect, useRef } from 'react'
import type { TrackingResult } from '@/types/tracking'

export function useTrackingFocus(result: TrackingResult | null, editing: boolean, deleteRecovery: string | null) {
  const contentRef = useRef<HTMLDivElement | null>(null)
  const codeRef = useRef<HTMLInputElement | null>(null)
  const resultVersion = result ? `${result.trackingCode}:${result.updatedAt}` : null
  const previous = useRef({ resultVersion, editing, deleteRecovery })

  useLayoutEffect(() => {
    const before = previous.current
    previous.current = { resultVersion, editing, deleteRecovery }
    const content = contentRef.current
    if (!content) return
    if (!resultVersion && deleteRecovery !== 'missing') return
    if (before.resultVersion === resultVersion && before.editing === editing && before.deleteRecovery === deleteRecovery) return
    if (before.editing && editing) return
    const target = editing
      ? content.querySelector<HTMLElement>('input:not(:disabled), textarea:not(:disabled), [role="combobox"]:not([aria-disabled="true"])')
      : before.editing ? content.querySelector<HTMLElement>('[data-tracking-edit]') : content
    // Leave the page where it is unless the new content starts out of sight.
    const { top } = content.getBoundingClientRect()
    if (top < 0 || top > window.innerHeight / 2) content.scrollIntoView({ block: 'start' })
    const focusTarget = target ?? content
    focusTarget.focus({ preventScroll: true })
  }, [deleteRecovery, editing, resultVersion])

  const registerTrackingContent = useCallback((element: HTMLDivElement | null): void => {
    contentRef.current = element
  }, [])

  function restoreSearchFocus(): HTMLElement | false {
    const active = document.activeElement
    if (active?.isConnected && active !== document.body && !active.closest('[role="alertdialog"]')) return false
    return codeRef.current ?? false
  }

  return { registerTrackingContent, codeRef, restoreSearchFocus }
}
