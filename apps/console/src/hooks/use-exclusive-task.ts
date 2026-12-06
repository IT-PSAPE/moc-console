import { useCallback, useEffect, useRef, useState } from "react"
import { useTaskLifetime } from "./use-task-lifetime"

/** Shares one synchronous lock across competing operations in an editor. */
export function useExclusiveTask(scope: string) {
  const lifetime = useTaskLifetime(scope)
  const pendingRef = useRef<AbortController | null>(null)
  const [isPending, setPending] = useState(false)

  useEffect(() => { pendingRef.current = null; setPending(false) }, [scope])

  const run = useCallback(async <T,>(task: (signal: AbortSignal) => Promise<T>): Promise<T | undefined> => {
    if (pendingRef.current && !pendingRef.current.signal.aborted) return undefined
    const controller = lifetime.start()
    if (controller.signal.aborted) return undefined
    pendingRef.current = controller
    setPending(true)
    try {
      return await task(controller.signal)
    } finally {
      lifetime.finish(controller)
      if (pendingRef.current === controller) {
        pendingRef.current = null
        if (!controller.signal.aborted) setPending(false)
      }
    }
  }, [lifetime])

  return { state: { isPending }, actions: { run } }
}
