import { useCallback, useEffect, useRef, useState } from "react"
import { canUseFullscreen } from "./broadcast-capabilities"

export function useBroadcastFullscreen() {
  const playerRoot = useRef<HTMLElement | null>(null)
  const fullscreenTrigger = useRef<HTMLButtonElement | null>(null)
  const wasFullscreen = useRef(false)
  const [canFullscreen] = useState(canUseFullscreen)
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
      // A refused fullscreen request leaves playback exactly as it was.
      fullscreenTrigger.current = null
    }
  }

  function toggleFullscreenQueue(): void {
    setIsFullscreenQueueOpen((open) => !open)
  }

  return {
    state: { canFullscreen, isFullscreen, isFullscreenQueueOpen },
    actions: { setPlayerRoot, toggleFullscreen, toggleFullscreenQueue },
  }
}
