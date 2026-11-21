import { useCallback, useEffect, useRef, useState } from "react"

export function useBroadcastFullscreen(onError: (message: string) => void) {
  const playerRoot = useRef<HTMLElement | null>(null)
  const fullscreenTrigger = useRef<HTMLButtonElement | null>(null)
  const wasFullscreen = useRef(false)
  const [isFullscreen, setIsFullscreen] = useState(false)
  const [isFullscreenQueueOpen, setIsFullscreenQueueOpen] = useState(false)

  useEffect(() => {
    function handleFullscreenChange(): void {
      const isPlayerFullscreen = playerRoot.current !== null && document.fullscreenElement === playerRoot.current
      setIsFullscreen(isPlayerFullscreen)

      if (wasFullscreen.current && !isPlayerFullscreen) {
        setIsFullscreenQueueOpen(false)
        fullscreenTrigger.current?.focus({ preventScroll: true })
        fullscreenTrigger.current = null
      }

      wasFullscreen.current = isPlayerFullscreen
    }

    document.addEventListener("fullscreenchange", handleFullscreenChange)
    return () => document.removeEventListener("fullscreenchange", handleFullscreenChange)
  }, [])

  const setPlayerRoot = useCallback(function setPlayerRoot(element: HTMLElement | null): void {
    playerRoot.current = element
  }, [])

  async function toggleFullscreen(trigger: HTMLButtonElement): Promise<void> {
    const root = playerRoot.current
    if (!root) return

    try {
      if (document.fullscreenElement === root) {
        await document.exitFullscreen()
      } else {
        fullscreenTrigger.current = trigger
        await root.requestFullscreen()
        trigger.focus({ preventScroll: true })
      }
    } catch {
      onError("Fullscreen is not available in this browser.")
    }
  }

  function toggleFullscreenQueue(): void {
    setIsFullscreenQueueOpen((open) => !open)
  }

  return {
    state: { isFullscreen, isFullscreenQueueOpen },
    actions: { setPlayerRoot, toggleFullscreen, toggleFullscreenQueue },
  }
}
