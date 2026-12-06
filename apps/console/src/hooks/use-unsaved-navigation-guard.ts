import { useCallback, useEffect, useRef, useState } from "react"
import { useBlocker } from "react-router-dom"
import { useWorkspace } from "@/lib/workspace-context"
import { useBeforeUnloadWarning } from "@moc/ui/hooks/use-before-unload-warning"

type UnsavedNavigationGuardOptions = {
  isDirty: boolean
  save: () => Promise<boolean | void>
  discard: () => void
}

export function useUnsavedNavigationGuard({ isDirty, save, discard }: UnsavedNavigationGuardOptions) {
  const { registerNavigationGuard } = useWorkspace()
  const continuationRef = useRef<(() => void) | null>(null)
  const approvedRef = useRef(false)
  const continuationVersionRef = useRef(0)
  const focusReturnRef = useRef<HTMLElement | null>(null)
  const [isPromptOpen, setPromptOpen] = useState(false)
  const shouldBlock = useCallback(() => isDirty && !approvedRef.current, [isDirty])
  const blocker = useBlocker(shouldBlock)
  useBeforeUnloadWarning(isDirty)

  const captureFocusReturn = useCallback(() => {
    if (typeof document === "undefined") return
    if (focusReturnRef.current?.isConnected) return
    const activeElement = document.activeElement
    focusReturnRef.current = activeElement instanceof HTMLElement && activeElement !== document.body ? activeElement : null
  }, [])

  useEffect(() => {
    if (blocker.state === "blocked" && continuationRef.current === null) captureFocusReturn()
  }, [blocker.state, captureFocusReturn])

  const requestContinue = useCallback((continuation: () => void) => {
    if (!isDirty) {
      continuation()
      return
    }
    captureFocusReturn()
    continuationVersionRef.current += 1
    continuationRef.current = continuation
    setPromptOpen(true)
  }, [captureFocusReturn, isDirty])

  useEffect(() => registerNavigationGuard(requestContinue), [registerNavigationGuard, requestContinue])

  function proceed() {
    continuationVersionRef.current += 1
    const continuation = continuationRef.current
    continuationRef.current = null
    setPromptOpen(false)
    focusReturnRef.current = null
    if (continuation) {
      approvedRef.current = true
      continuation()
      approvedRef.current = false
    } else if (blocker.state === "blocked") blocker.proceed()
  }

  async function saveAndContinue() {
    const version = continuationVersionRef.current
    if (await save() !== false && version === continuationVersionRef.current) proceed()
  }

  function discardAndContinue() {
    discard()
    proceed()
  }

  function cancel() {
    continuationVersionRef.current += 1
    continuationRef.current = null
    setPromptOpen(false)
    if (blocker.state === "blocked") blocker.reset()
    restoreFocusAfterCancel()
  }

  function restoreFocusAfterCancel() {
    const focusTarget = focusReturnRef.current
    focusReturnRef.current = null
    if (!focusTarget?.isConnected) return
    if (typeof window === "undefined") {
      focusTarget.focus()
      return
    }
    window.requestAnimationFrame(() => {
      if (focusTarget.isConnected) focusTarget.focus({ preventScroll: true })
    })
  }

  return {
    state: { isBlocked: isPromptOpen || blocker.state === "blocked" },
    actions: { requestContinue, saveAndContinue, discardAndContinue, cancel },
  }
}
