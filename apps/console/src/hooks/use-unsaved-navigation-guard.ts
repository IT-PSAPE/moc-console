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
  const [isPromptOpen, setPromptOpen] = useState(false)
  const shouldBlock = useCallback(() => isDirty && !approvedRef.current, [isDirty])
  const blocker = useBlocker(shouldBlock)
  useBeforeUnloadWarning(isDirty)

  const requestContinue = useCallback((continuation: () => void) => {
    if (!isDirty) {
      continuation()
      return
    }
    continuationVersionRef.current += 1
    continuationRef.current = continuation
    setPromptOpen(true)
  }, [isDirty])

  useEffect(() => registerNavigationGuard(requestContinue), [registerNavigationGuard, requestContinue])

  function proceed() {
    continuationVersionRef.current += 1
    const continuation = continuationRef.current
    continuationRef.current = null
    setPromptOpen(false)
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
  }

  return {
    state: { isBlocked: isPromptOpen || blocker.state === "blocked" },
    actions: { requestContinue, saveAndContinue, discardAndContinue, cancel },
  }
}
